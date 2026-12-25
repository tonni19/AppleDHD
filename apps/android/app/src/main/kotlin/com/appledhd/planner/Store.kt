package com.appledhd.planner

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.appledhd.planner.core.*
import java.io.File
import java.io.IOException

fun log(e: Throwable) { Log.w("appledhd", e) }

/** The planner on this phone: one file, written a moment after every change, with yesterday's kept beside it. */
class Store(private val context: Context, private val home: File = context.filesDir) {
    private val main = File(home, "planner.json")
    private val spare = File(home, "planner.spare.json")
    private val copies = File(home, "copies")
    private val hand = Handler(Looper.getMainLooper())

    var data by mutableStateOf(Planner()); private set
    class Step(val label: String, val before: Planner, val after: Planner, val whole: Boolean)
    /** The last thing that can be taken back, for a few seconds. */
    var last by mutableStateOf<Step?>(null); private set
    /** What went wrong with the file: "broken", "spare" or "unsaved". */
    var problem by mutableStateOf<String?>(null); private set
    /** There was a planner here when the app started. */
    var found = false; private set
    /** When it was last changed by hand. */
    var touched = 0L; private set
    private var dirty = false
    private val soon = Runnable { flush() }
    private val forget = Runnable { last = null }
    val settings get() = data.settings

    var saved: () -> Unit = {}

    // Last, because reading the planner of the old app writes it down at once.
    init { open() }
    private fun open() {
        if (!main.exists() && !spare.exists()) {
            // The first appledhd for Android was the website in a frame, and kept its planner here.
            context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("appledhd.data", null)?.let(Saved::read)?.let { data = it; found = true; dirty = true; flush() }
            return
        }
        found = true
        read(main)?.let { data = it; return }
        try { if (main.exists()) main.copyTo(File(home, "planner-unreadable-${System.currentTimeMillis()}.json"), true) } catch (e: IOException) { log(e) }
        val old = read(spare)
        if (old != null) { data = old; problem = "spare" } else problem = "broken"
    }
    private fun read(f: File): Planner? = try { if (f.exists()) Saved.read(f.readText()) else null } catch (e: IOException) { log(e); null }

    /** Changes the planner. With a label it can be taken back for a few seconds. Anything done here counts for today's streak. */
    fun act(label: String? = null, f: Planner.() -> Planner) = put(label) { val n = f(); if (n === this) this else n.markActive(Days.today()) }
    /** Settings change how the app looks, not what was done, so they leave the streak alone. */
    fun quiet(f: Planner.() -> Planner) = put(null, f = f)
    fun set(f: Settings.() -> Settings) = put(null) { copy(settings = settings.f()) }
    /** Puts another planner in the place of this one, whole. */
    fun replace(p: Planner, label: String) = put(label, true) { p }
    /** What came from another device. It is nobody's last step here, so it cannot be taken back here either. */
    fun take(p: Planner) { val t = touched; put(null) { p }; touched = t }
    private fun put(label: String?, whole: Boolean = false, f: Planner.() -> Planner) {
        val was = data
        data = was.f()
        if (data === was) return
        touched = System.currentTimeMillis()
        if (label != null) { last = Step(label, was, data, whole); hand.removeCallbacks(forget); hand.postDelayed(forget, 7000) }
        dirty = true; hand.removeCallbacks(soon); hand.postDelayed(soon, 400)
    }
    fun takeBack() { val l = last ?: return; settled(); put(null) { if (l.whole) l.before else Undo.revert(this, l.before, l.after) } }
    fun settled() { last = null; hand.removeCallbacks(forget) }
    fun known() { problem = null }

    /** Told after every save: the reminders follow what is on disk. */
    fun flush() {
        hand.removeCallbacks(soon)
        if (!dirty) return
        try {
            home.mkdirs()
            val next = File(home, "planner.json.new")
            next.outputStream().use { it.write(Saved.write(data).toByteArray()); it.fd.sync() }
            if (main.exists() && problem != "broken") { if (!spare.exists() || dayOf(spare) < Days.today()) main.copyTo(spare, true); daily() }
            if (!next.renameTo(main)) throw IOException("the planner could not be put in its place")
            dirty = false
            if (problem == "unsaved") known()
        } catch (e: IOException) { log(e); problem = "unsaved" }
        saved()
    }
    private fun dayOf(f: File) = Days.iso(Days.moment(f.lastModified().toDouble()))

    // ------------------------------------------------------------ the last ten days
    /** The planner as it was at the end of each day it was used, for ten of them: a mistake found out later can still be taken back. */
    private fun daily() {
        val on = dayOf(main)
        if (on >= Days.today()) return
        copies.mkdirs()
        main.copyTo(File(copies, "planner-$on.json"), true)
        kept().drop(10).forEach { it.delete() }
    }
    /** A copy of the planner as it is, under a name of its own. */
    fun aside(name: String) { try { if (main.exists()) { copies.mkdirs(); main.copyTo(File(copies, "$name-${Days.today()}.json"), true) } } catch (e: IOException) { log(e) } }
    private fun kept() = copies.listFiles { f -> COPY.matches(f.name) }.orEmpty().sortedByDescending { it.name }
    fun earlier(): List<Pair<String, Planner>> = kept().mapNotNull { f -> val d = f.name.substring(8, 18); read(f)?.takeIf { Days.isDay(d) }?.let { d to it } }

    companion object {
        private val COPY = Regex("""planner-[0-9]{4}-[0-9]{2}-[0-9]{2}\.json""")
        private var one: Store? = null
        /** The window, a reminder and its buttons all work on the same planner. */
        fun of(context: Context): Store = one ?: Store(context.applicationContext).also { s -> one = s; s.saved = { Remind.sync(context.applicationContext); Cloud.of(context).changed() } }
    }
}
