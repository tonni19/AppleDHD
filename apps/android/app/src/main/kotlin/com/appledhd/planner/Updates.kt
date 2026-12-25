package com.appledhd.planner

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.ConnectivityManager
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * New versions, from the project's public releases on GitHub. A download is only used when its size and its SHA-256 are the ones GitHub states for that file,
 * and Android itself refuses anything that is not signed with the same key as the app that is here. Nothing about you or your planner is sent.
 */
object Updates {
    private const val LIST = "https://api.github.com/repos/tonni19/AppleDHD/releases?per_page=20"
    private val NAMED = Regex("""AppleDHD-([0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4})\.apk""")
    private val SUMMED = Regex("sha256:([0-9a-f]{64})")
    /** "", "looking", "none", "found", "coming", "ready" or "failed". */
    var state by mutableStateOf(""); private set
    var next by mutableStateOf<String?>(null); private set
    var part by mutableFloatStateOf(0f); private set
    var why by mutableStateOf(""); private set
    private var notes = ""
    private var on by mutableStateOf<Boolean?>(null)
    private lateinit var app: Context
    private val book get() = app.getSharedPreferences("updates", Context.MODE_PRIVATE)
    var auto: Boolean get() = on ?: book.getBoolean("auto", true).also { on = it }; set(v) { on = v; book.edit().putBoolean("auto", v).apply() }

    /** A copy from a store is that store's to replace, and a test copy is nobody's. */
    fun can(c: Context): Boolean {
        app = c.applicationContext
        if (BuildConfig.DEBUG) return false
        val from = try { if (Build.VERSION.SDK_INT >= 30) c.packageManager.getInstallSourceInfo(c.packageName).installingPackageName else @Suppress("DEPRECATION") c.packageManager.getInstallerPackageName(c.packageName) } catch (e: Exception) { log(e); null }
        return from != "com.android.vending"
    }
    /** Once the app opens, and not again for four hours. */
    fun start(ui: Ui) {
        if (!can(ui.context)) return
        val here = BuildConfig.VERSION_NAME
        val seen = book.getString("seen", null)
        if (seen != here) { book.edit().putString("seen", here).apply(); if (seen != null && lines(app, false).isNotEmpty()) ui.tell("AppleDHD is now version $here", "what is new", 15000) { ui.news(false) } }
        if (auto && System.currentTimeMillis() - book.getLong("looked", 0) > 4 * 3600_000L) look(ui, true)
    }

    // ------------------------------------------------------------ looking
    class Release(val version: String, val notes: String, val url: String, val size: Long, val sum: String)
    fun newer(a: String, b: String): Boolean { val x = a.split('.').map(String::toInt); val y = b.split('.').map(String::toInt); for (i in 0..2) if (x[i] != y[i]) return x[i] > y[i]; return false }
    /** The newest finished version for Android that is newer than this one. What counts is the version in the name of the file: a release may be for the computer alone. */
    fun newest(json: String, here: String): Release? {
        var best: Release? = null
        val all = JSONArray(json)
        for (i in 0 until all.length()) {
            val r = all.getJSONObject(i)
            if (r.optBoolean("draft") || r.optBoolean("prerelease")) continue
            val files = r.optJSONArray("assets") ?: continue
            for (k in 0 until files.length()) {
                val f = files.getJSONObject(k)
                val v = NAMED.matchEntire(f.optString("name"))?.groupValues?.get(1) ?: continue
                val sum = SUMMED.matchEntire(f.optString("digest"))?.groupValues?.get(1) ?: continue
                if (newer(v, here) && (best == null || newer(v, best.version))) best = Release(v, r.optString("body"), f.optString("browser_download_url"), f.optLong("size"), sum)
            }
        }
        return best
    }
    /** By itself it only fetches where that costs nothing; asked to, it fetches anywhere. */
    fun look(ui: Ui, get: Boolean, asked: Boolean = false) {
        if (state == "looking" || state == "coming" || !can(ui.context)) return
        state = "looking"
        ui.scope?.launch {
            try {
                val found = withContext(Dispatchers.IO) { newest(read(LIST), BuildConfig.VERSION_NAME) }
                book.edit().putLong("looked", System.currentTimeMillis()).apply()
                if (found == null) { next = null; file().delete(); state = "none"; return@launch }
                next = found.version; notes = found.notes
                val metered = (app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).isActiveNetworkMetered
                if (!withContext(Dispatchers.IO) { whole(found) }) {
                    if (!get || metered && !asked) { state = "found"; ui.tell("version ${found.version} of AppleDHD is out", "get it", 12000) { look(ui, true, true) }; return@launch }
                    part = 0f; state = "coming"
                    withContext(Dispatchers.IO) { fetch(found) }
                }
                state = "ready"
                ui.tell("version ${found.version} is ready to go in", "put it in", 15000) { install(ui) }
            } catch (e: IOException) { log(e); why = e.message?.takeIf { it.startsWith("the ") } ?: "github could not be reached"; state = "failed" }
            catch (e: JSONException) { log(e); why = "github gave an answer that makes no sense"; state = "failed" }
        } ?: run { state = "" }
    }
    private fun trusted(u: URL) = u.protocol == "https" && (u.host == "github.com" || u.host.endsWith(".github.com") || u.host.endsWith(".githubusercontent.com"))
    /** GitHub hands downloads over to its own file servers. Anywhere else is refused. */
    private fun follow(from: String): HttpURLConnection {
        var at = URL(from)
        repeat(6) {
            if (!trusted(at)) throw IOException("the download is not on github")
            val c = (at.openConnection() as HttpURLConnection).apply { instanceFollowRedirects = false; connectTimeout = 20000; readTimeout = 40000; setRequestProperty("User-Agent", "AppleDHD") }
            if (c.responseCode in 300..399) { at = URL(at, c.getHeaderField("Location") ?: throw IOException("the download has moved")); c.disconnect() } else if (c.responseCode in 200..299) return c else { val n = c.responseCode; c.disconnect(); throw IOException("github said $n") }
        }
        throw IOException("the download was sent round in circles")
    }
    private fun read(url: String): String { val c = follow(url); try { return c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) } } finally { c.disconnect() } }

    // ------------------------------------------------------------ fetching and putting it in
    private fun file() = File(app.cacheDir, "update.apk")
    private fun sumOf(f: File): String { val d = MessageDigest.getInstance("SHA-256"); f.inputStream().use { s -> val b = ByteArray(1 shl 16); while (true) { val n = s.read(b); if (n < 0) break; d.update(b, 0, n) } }; return d.digest().joinToString("") { "%02x".format(java.util.Locale.ROOT, it) } }
    private fun whole(r: Release) = file().let { it.exists() && it.length() == r.size && sumOf(it) == r.sum }
    private fun fetch(r: Release) {
        val half = File(app.cacheDir, "update.part")
        val c = follow(r.url)
        try { c.inputStream.use { from -> half.outputStream().use { to -> val b = ByteArray(1 shl 16); var got = 0L; while (true) { val n = from.read(b); if (n < 0) break; got += n; if (got > r.size) break; to.write(b, 0, n); val p = got.toFloat() / r.size; if (p - part >= 0.02f) part = p } } } } finally { c.disconnect() }
        if (half.length() != r.size || sumOf(half) != r.sum) { half.delete(); throw IOException("the download did not arrive whole, so it was thrown away") }
        file().delete()
        if (!half.renameTo(file())) throw IOException("the download could not be kept")
    }
    /** Handed to Android's own installer, which compares the signature and asks before it changes anything. */
    fun install(ui: Ui) {
        if (state != "ready") return
        ui.store.flush()
        ui.scope?.launch {
            try {
                withContext(Dispatchers.IO) {
                    val to = app.packageManager.packageInstaller
                    val id = to.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(app.packageName); setSize(file().length()); if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED) })
                    to.openSession(id).use { s -> s.openWrite("appledhd", 0, file().length()).use { out -> file().inputStream().use { it.copyTo(out) }; s.fsync(out) }; s.commit(PendingIntent.getBroadcast(app, id, Intent(app, Installed::class.java), PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0).intentSender) }
                }
            } catch (e: IOException) { log(e); ui.tell("the update could not be handed over. is there space left?") } catch (e: SecurityException) { log(e); ui.tell("android did not allow the update") }
        }
    }
    /** What android answered, until somebody has read it. */
    var answer by mutableStateOf<String?>(null)

    /** What changed, line by line: in the version that is waiting, or in this one from the list that comes with it. */
    fun lines(c: Context, waiting: Boolean): List<String> {
        val text = if (waiting) notes else c.resources.openRawResource(R.raw.changelog).use { it.readBytes().toString(Charsets.UTF_8) }.let { all -> Regex("""^## ${Regex.escape(BuildConfig.VERSION_NAME.removeSuffix("-test"))}\b[^\n]*\n(.*?)(?=^## |\z)""", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.MULTILINE)).find(all)?.groupValues?.get(1) ?: "" }
        return text.lines().map { it.trim() }.filter { it.startsWith("- ") }.map { it.drop(2).replace(Regex("""\*\*|`"""), "").replace(Regex("""\[([^\]]+)\]\([^)]+\)"""), "$1").trim() }.take(24)
    }
}
/** Android's answer to an update: it wants a yes from the person, or something stood in the way. */
class Installed : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) = when (val s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
        PackageInstaller.STATUS_PENDING_USER_ACTION -> { val ask = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_INTENT); if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); Unit }
        PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> Unit
        else -> Updates.answer = if (s == PackageInstaller.STATUS_FAILURE_STORAGE) "there is not enough room for the update" else if (s == PackageInstaller.STATUS_FAILURE_CONFLICT || s == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) "this update does not fit the copy that is here" else "the update did not go in"
    }
}
