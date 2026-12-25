package com.appledhd.planner

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.provider.Settings.Global
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.appledhd.planner.core.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream

/**
 * The same planner on every device a person signs in on. It goes through their own Google Drive, in the folder Drive keeps for this app: each device has
 * one file there with all it knows, and reads the files of the others. Nobody else's computer is in between, and AppleDHD can open nothing else in that Drive.
 */
class Cloud(private val context: Context, private val store: Store, private val keys: Keys, private val google: String = "https://www.googleapis.com", home: File = context.noBackupFilesDir) {
    /** Who hands out the permission: Android itself, or a test. */
    interface Keys {
        val can: Boolean
        /** A permission that works now, without asking anybody anything. Null when only the person can give it. */
        suspend fun pass(email: String, fresh: Boolean): String?
    }
    /** Google said no. [ended]: only signing in again helps. */
    class Refused(why: String, val ended: Boolean = false) : IOException(why)
    data class Device(val name: String, val seen: Double, val here: Boolean)

    val can get() = keys.can
    /** "out", "asking", "busy", "good" or "failed". */
    var state by mutableStateOf("out"); private set
    /** Why the last round came to nothing, or why it stopped. */
    var why by mutableStateOf(""); private set
    var email by mutableStateOf(""); private set
    var last by mutableStateOf<Double?>(null); private set
    var devices by mutableStateOf(emptyList<Device>()); private set
    var on by mutableStateOf(false); private set
    /** Something to say once, by whoever has a screen. */
    var said by mutableStateOf<String?>(null)
    /** Somebody is carrying something that must not change under their finger. */
    var held: () -> Boolean = { false }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val turn = Mutex()
    private val book = File(home, "sync.json")
    private val name = (if (Build.VERSION.SDK_INT >= 25) Global.getString(context.contentResolver, Global.DEVICE_NAME) else null)?.takeIf { it.isNotBlank() } ?: Build.MODEL ?: "a phone"

    // ------------------------------------------------------------ what is remembered
    private var known: SyncState? = null
    private var shadow: Map<String, Any?> = emptyMap()
    private var file = ""
    private var seen = mutableMapOf<String, String>()
    private var sent = 0.0
    private var owed = false
    /** This device's own file is read as well, once: it knows more than the planner that is here. */
    private var again = false
    private var moved = false
    private var taking = false
    private var missed = 0
    private var looked = 0L

    init { open() }
    private fun open() {
        val o = try { if (book.exists()) Json.read(book.readText()) as? Map<*, *> else null } catch (e: IOException) { log(e); null } catch (e: Json.Bad) { log(e); null } ?: return
        known = Sync.state(o["state"]) ?: return
        email = o["email"] as? String ?: ""; file = o["file"] as? String ?: ""; sent = o["sent"] as? Double ?: 0.0; owed = o["owed"] == true; on = o["on"] != false
        (o["seen"] as? Map<*, *>)?.forEach { (k, v) -> seen[k as String] = v as? String ?: "" }
        // A planner that could not be read, or is not there, must not look like one in which everything was deleted.
        if (store.problem != null || !store.found) rejoin() else shadow = Sync.flatten(Sync.build(known!!.all, store.data))
        if (on) state = "good" else { state = "failed"; why = AGAIN }
    }
    private fun keep() {
        // What is noted down here may never run ahead of the planner on disk: next time the difference would look like something that was deleted.
        val s = known ?: return
        if (store.problem == "unsaved") return
        moved = false
        try {
            val next = File(book.path + ".new")
            next.writeText(Json.write(mapOf("email" to email, "file" to file, "sent" to sent, "owed" to owed, "on" to on, "seen" to seen.toMap(), "state" to Sync.tree(s))))
            if (!next.renameTo(book)) throw IOException("the notes on syncing could not be put in their place")
        } catch (e: IOException) { log(e) }
    }
    private fun rejoin() { known = Sync.join(known?.dev ?: Saved.newId(), store.data); shadow = Sync.flatten(store.data); seen.clear(); sent = 0.0; again = true }

    // ------------------------------------------------------------ the clockwork
    private var soon: Job? = null
    private var often: Job? = null
    /** Told after every save. */
    fun changed() { if (on && !taking) { soon?.cancel(); soon = scope.launch { delay(2500); round() } } }
    /** The app is in front, or no longer. */
    fun front(yes: Boolean) {
        often?.cancel()
        if (!on) return
        if (yes) often = scope.launch { while (true) { val wait = if (missed > 0) minOf(600_000L, 15_000L shl minOf(missed, 6)) else 30_000L; val rest = looked + wait - System.currentTimeMillis(); if (rest <= 0 || looked == 0L) round() else delay(minOf(rest, 5000)) } }
        else { note(); if (owed) { Errand.once(context); soon?.cancel(); scope.launch { round() } } }
    }
    fun look() { if (state == "good" || state == "failed") state = "busy"; scope.launch { round() } }

    /** Notes down what was changed here since the last time. */
    private fun note() {
        val s = known ?: return
        val now = Sync.flatten(store.data)
        val next = Sync.stamp(s, shadow, now, Days.now())
        shadow = now
        if (next !== s) { known = next; owed = true; moved = true }
    }

    /** Once around: what the others wrote comes in, what was changed here goes out. True when nothing is left to do. */
    suspend fun round(): Boolean {
        if (!on) return true
        if (!turn.tryLock()) { turn.lock(); turn.unlock(); return round() }
        looked = System.currentTimeMillis()
        if (state != "good") state = "busy"
        try {
            val l = io { list() }
            if (file != "" && l.none { it.id == file } && io { gone(file) }) { stop("the copy in google drive was deleted, so syncing stopped. your planner is still here"); return true }
            val came = l.filter { (it.id != file || again) && seen[it.id] != it.at }.mapNotNull { f -> io { get(f.id) }?.let { f to it } }
            // Not under somebody's hands: a page being written or a task being carried stays as it is until they pause.
            if (came.isNotEmpty()) for (i in 0 until 120) if (held() || System.currentTimeMillis() - store.touched < 2000) delay(500) else break
            note()
            for ((f, all) in came) { val s = known!!; known = withContext(Dispatchers.Default) { Sync.merge(s, all) }; seen[f.id] = f.at }
            if (came.isNotEmpty()) { moved = true; note(); take() }
            again = false
            seen.keys.retainAll(l.map { it.id }.toSet())
            // What came from the others is passed on now and then as well, so nothing hangs on one device's file alone.
            if (owed || file == "" || Days.now() - sent > 86400000) {
                owed = false; moved = true
                val s = known!!
                try { io { put(s) } } catch (e: IOException) { owed = true; throw e } catch (e: CancellationException) { owed = true; throw e }
                sent = Days.now()
            }
            devices = listOf(Device(name, Days.now(), true)) + l.filter { it.id != file }.map { Device(it.name, it.whenSeen(), false) }.sortedByDescending { it.seen }
            if (moved) keep()
            missed = 0; last = Days.now(); why = ""; state = "good"
            return true
        } catch (e: Refused) {
            log(e)
            if (e.ended) { on = false; often?.cancel(); why = AGAIN } else { missed++; why = e.message!! }
            state = "failed"; keep()
        } catch (e: IOException) { log(e); missed++; why = "google could not be reached. it is tried again by itself"; state = "failed"; keep() }
        catch (e: Json.Bad) { log(e); missed++; why = "google gave an answer that makes no sense"; state = "failed"; keep() }
        finally { turn.unlock() }
        return false
    }
    private fun take() {
        val p = Sync.build(known!!.all, store.data)
        val now = Sync.flatten(p)
        if (now == shadow) return
        taking = true
        try { shadow = now; store.take(p); store.flush() } finally { taking = false }
    }

    // ------------------------------------------------------------ signing in and out
    fun asking(yes: Boolean) { state = if (yes) "asking" else if (on) "good" else "out"; if (yes) why = "" }
    fun refused(text: String) { asking(false); why = text; said = text }
    fun enter(pass: String) { scope.launch { joined(pass) } }
    /** The person said yes, and this is the permission. */
    suspend fun joined(pass: String) {
        state = "busy"
        val who = try { io { mail(pass) } } catch (e: IOException) { log(e); refused("google could not be reached. try again in a moment"); return }
        store.flush(); store.aside("planner-before-sync")
        if (who != email) { known = null; file = "" }
        email = who; on = true
        if (known == null) rejoin()
        keep(); missed = 0
        if (round()) said = if (devices.size > 1) "signed in. your devices now share one planner" else "signed in. do the same on your other devices"
        Errand.often(context, true)
        front(true)
    }
    /** The planner stays, here and in Drive; only this device stops following the others. */
    fun signOut() { scope.launch { note(); if (owed) round(); if (on) stop("") } }
    /** Takes every device's file out of Drive. The planner stays on the devices, which find theirs gone and stop syncing. */
    fun delete() { scope.launch {
        state = "busy"; turn.lock()
        val ok = try { io { for (f in list()) call("DELETE", "$google/drive/v3/files/${f.id}", miss = true) }; true } catch (e: IOException) { log(e); false } finally { turn.unlock() }
        if (ok) stop("the copy in google drive is deleted. your planner is still here") else { why = "it could not be deleted now. try again"; state = "failed" }
    } }
    private fun stop(text: String) {
        on = false; known = null; shadow = emptyMap(); file = ""; seen.clear(); sent = 0.0; owed = false; again = false; email = ""; devices = emptyList(); last = null
        soon?.cancel(); often?.cancel(); book.delete(); Errand.often(context, false)
        why = text; state = "out"; if (text != "") said = text
    }

    // ------------------------------------------------------------ talking to Google
    private suspend fun <T> io(f: suspend () -> T) = withContext(Dispatchers.IO) { f() }
    private class Remote(val id: String, val name: String, val at: String) { fun whenSeen() = try { Instant.parse(at).toEpochMilli().toDouble() } catch (_: java.time.format.DateTimeParseException) { Days.now() } }
    private class Answer(val code: Int, val body: ByteArray) { fun tree() = Json.read(body.toString(Charsets.UTF_8)) as? Map<*, *> ?: emptyMap<String, Any?>() }
    private fun ask(how: String, url: String, pass: String, body: ByteArray? = null, kind: String = "application/octet-stream"): Answer {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            // The permission is never carried on to another address.
            c.instanceFollowRedirects = false; c.connectTimeout = 20000; c.readTimeout = 60000
            c.requestMethod = if (how == "PATCH") "POST" else how
            if (how == "PATCH") c.setRequestProperty("X-HTTP-Method-Override", "PATCH")
            c.setRequestProperty("Authorization", "Bearer $pass")
            if (body != null) { c.doOutput = true; c.setRequestProperty("Content-Type", kind); c.setFixedLengthStreamingMode(body.size); c.outputStream.use { it.write(body) } }
            val code = c.responseCode
            return Answer(code, (if (code < 400) c.inputStream else c.errorStream)?.use { it.readBytes() } ?: ByteArray(0))
        } finally { c.disconnect() }
    }
    private suspend fun call(how: String, url: String, body: ByteArray? = null, kind: String = "application/octet-stream", miss: Boolean = false): Answer {
        for (i in 0..1) {
            val r = ask(how, url, keys.pass(email, i > 0) ?: throw Refused(AGAIN, true), body, kind)
            if (r.code in 200..299 || miss && r.code == 404) return r
            if (r.code == 401) { if (i == 0) continue; throw Refused(AGAIN, true) }
            if ("storageQuotaExceeded" in r.body.toString(Charsets.UTF_8)) throw Refused("your google drive is full, so changes wait here until there is room")
            throw IOException("drive answered ${r.code} to $how")
        }
        throw IOException("drive did not answer")
    }
    private fun mail(pass: String): String {
        val r = ask("GET", "$google/drive/v3/about?fields=user(emailAddress)", pass)
        if (r.code != 200) throw IOException("drive answered ${r.code}")
        return (r.tree()["user"] as? Map<*, *>)?.get("emailAddress") as? String ?: "your google account"
    }
    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
    private suspend fun list(): List<Remote> {
        val l = mutableListOf<Remote>()
        var page: String? = null
        do {
            val o = call("GET", "$google/drive/v3/files?spaces=appDataFolder&pageSize=100&q=${enc("name contains 'appledhd-' and trashed = false")}&fields=${enc("nextPageToken,files(id,name,description,modifiedTime)")}${page?.let { "&pageToken=" + enc(it) } ?: ""}").tree()
            for (f in o["files"] as? List<*> ?: emptyList<Any>()) { val m = f as? Map<*, *> ?: continue; l += Remote(m["id"] as? String ?: continue, m["description"] as? String ?: "another device", m["modifiedTime"] as? String ?: "") }
            page = o["nextPageToken"] as? String
        } while (page != null)
        return l
    }
    private suspend fun gone(id: String) = call("GET", "$google/drive/v3/files/$id?fields=id,trashed", miss = true).let { it.code == 404 || it.tree()["trashed"] == true }
    /** What a device knows, or null when its file is not one of ours or went away in between. */
    private suspend fun get(id: String): Map<String, Known>? {
        val r = call("GET", "$google/drive/v3/files/$id?alt=media", miss = true)
        if (r.code == 404) return null
        val z = Inflater(true)
        return try { ((Json.read(InflaterInputStream(r.body.inputStream(), z).use { it.readBytes() }.toString(Charsets.UTF_8)) as? Map<*, *>)?.get("all") as? Map<*, *>)?.let(Sync::entries) }
        catch (e: IOException) { log(e); null } catch (e: Json.Bad) { log(e); null } finally { z.end() }
    }
    private suspend fun put(s: SyncState) {
        val z = Deflater(Deflater.DEFAULT_COMPRESSION, true)
        val o = ByteArrayOutputStream()
        DeflaterOutputStream(o, z).use { it.write(Json.write(Sync.tree(s) + mapOf("v" to 1, "app" to "appledhd")).toByteArray()) }
        z.end()
        if (file != "") { call("PATCH", "$google/upload/drive/v3/files/$file?uploadType=media&fields=id", o.toByteArray()); return }
        val edge = "appledhd" + Saved.newId()
        val about = Json.write(mapOf("name" to "appledhd-${s.dev}", "description" to name, "parents" to listOf("appDataFolder")))
        val body = "--$edge\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n$about\r\n--$edge\r\nContent-Type: application/octet-stream\r\n\r\n".toByteArray() + o.toByteArray() + "\r\n--$edge--\r\n".toByteArray()
        file = call("POST", "$google/upload/drive/v3/files?uploadType=multipart&fields=id", body, "multipart/related; boundary=$edge").tree()["id"] as? String ?: throw IOException("drive did not say where the file is")
    }

    companion object {
        private const val AGAIN = "google wants you to sign in again"
        private var one: Cloud? = null
        fun of(context: Context): Cloud = one ?: context.applicationContext.let { c -> Cloud(c, Store.of(c), Play(c)).also { one = it } }
    }
}

/** What syncing does while the app is closed, so a reminder for something that was added on the computer rings here as well. */
class Errand : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var job: Job? = null
    override fun onStartJob(p: JobParameters): Boolean { job = scope.launch { val ok = Cloud.of(this@Errand).round(); jobFinished(p, !ok && p.jobId == ONCE) }; return true }
    override fun onStopJob(p: JobParameters): Boolean { job?.cancel(); return p.jobId == ONCE }
    companion object {
        private const val OFTEN = 1
        private const val ONCE = 2
        private fun make(c: Context, id: Int) = JobInfo.Builder(id, ComponentName(c, Errand::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        private fun to(c: Context) = c.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
        /** Every quarter of an hour, which is as often as Android lets anything run. */
        fun often(c: Context, yes: Boolean) { if (!yes) { to(c).cancel(OFTEN); to(c).cancel(ONCE) } else if (to(c).allPendingJobs.none { it.id == OFTEN }) to(c).schedule(make(c, OFTEN).setPeriodic(900_000).setPersisted(true).build()) }
        /** As soon as there is a network, for what was changed just before the app was closed. */
        fun once(c: Context) { to(c).schedule(make(c, ONCE).setPersisted(true).build()) }
    }
}
