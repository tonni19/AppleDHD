package com.appledhd.planner

import android.os.Looper
import com.appledhd.planner.core.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.ServerSocket
import java.net.URL

/** Two phones and the pretend Google of apps/spec/google.py. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = "w411dp-h891dp-hdpi")
class Shared : Stage() {
    private val port = ServerSocket(0).use { it.localPort }
    private val google = "http://127.0.0.1:$port"
    private var server: Process? = null
    private fun call(path: String, how: String = "GET"): String { val u = URL(google + path).openConnection() as HttpURLConnection; u.requestMethod = how; return u.inputStream.use { it.readBytes().toString(Charsets.UTF_8) } }
    @Before fun begin() {
        val python = listOf("python", "python3").firstOrNull { try { ProcessBuilder(it, "--version").start().waitFor() == 0 } catch (_: IOException) { false } }
        assumeTrue("needs python", python != null)
        server = ProcessBuilder(python, File(System.getProperty("shots")!!).resolve("../../spec/google.py").canonicalPath, "$port").inheritIO().start()
        for (i in 0..100) try { call("/_log"); return } catch (_: IOException) { Thread.sleep(50) }
        fail("the pretend Google did not start")
    }
    @After fun end() { server?.destroy() }

    private inner class Phone(name: String) {
        val home = File(c.activity.cacheDir, name).apply { deleteRecursively(); mkdirs() }
        val store = Store(c.activity, home)
        var cloud = make()
        fun make() = Cloud(c.activity, store, object : Cloud.Keys { override val can = true; override suspend fun pass(email: String, fresh: Boolean): String? = if (allowed) "phone" else null }, google, home)
    }
    private var allowed = true
    /** Lets both the screen's thread and the others get on with it. */
    private fun run(f: suspend () -> Unit) {
        var done = false
        CoroutineScope(Dispatchers.Main).launch { f(); done = true }
        val end = System.currentTimeMillis() + 15000
        while (!done) { shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(10)); Thread.sleep(5); if (System.currentTimeMillis() > end) fail("took too long") }
    }
    private fun same(a: Phone, b: Phone) = assertEquals(Sync.flatten(a.store.data), Sync.flatten(b.store.data))

    @Test fun twoPhones() {
        call("/_pass")
        val a = Phone("a"); val b = Phone("b")
        a.store.replace(Sample.make(Settings(guideSeen = true, look = "matcha"), "2026-12-25"), "x")
        run { a.cloud.joined("phone") }; assertEquals("good", a.cloud.state); assertEquals("somebody@example.com", a.cloud.email)
        run { b.cloud.joined("phone") }
        same(a, b); assertEquals("matcha", b.store.data.settings.look); assertEquals(2, b.cloud.devices.size)
        // Both change something without knowing of each other.
        a.store.act { addTask(Saved.newId(), Draft(title = "water the plants", date = "2026-12-25"), "2026-12-25") }; val t = b.store.data.tasks.first { !it.done }; b.store.act { deleteTask(t.id) }
        Thread.sleep(2100); run { a.cloud.round(); b.cloud.round(); a.cloud.round() }
        same(a, b); assertTrue(b.store.data.tasks.any { it.title == "water the plants" }); assertFalse(a.store.data.tasks.any { it.id == t.id })
        // The app is closed after a change that never went out, and opened again.
        a.store.act { addTask(Saved.newId(), Draft(title = "call home", date = "2026-12-25"), "2026-12-25") }; a.store.flush(); a.cloud = a.make()
        run { a.cloud.round(); b.cloud.round() }; same(a, b); assertTrue(b.store.data.tasks.any { it.title == "call home" })
        // Google is away for a moment, and then the permission is gone.
        call("/_down?n=1", "POST"); a.store.act { addTask(Saved.newId(), Draft(title = "later", date = "2026-12-25"), "2026-12-25") }
        run { assertFalse(a.cloud.round()); assertEquals("failed", a.cloud.state); assertTrue(a.cloud.round()) }
        allowed = false; run { assertFalse(b.cloud.round()) }; assertFalse(b.cloud.on); allowed = true
        run { b.cloud.joined("phone") }; same(a, b); assertTrue(b.store.data.tasks.any { it.title == "later" })
        // Deleted for everybody: each keeps what it has.
        val n = b.store.data.tasks.size
        a.cloud.delete(); run { while (a.cloud.on) kotlinx.coroutines.delay(20); b.cloud.round() }
        assertEquals("out", b.cloud.state); assertTrue("deleted" in b.cloud.why); assertEquals(n, b.store.data.tasks.size); assertEquals("[]", call("/_files"))
    }
    @Test fun lostPlanner() {
        call("/_pass")
        val a = Phone("a"); a.store.replace(Sample.make(Settings(), "2026-12-25"), "x"); run { a.cloud.joined("phone") }; val n = a.store.data.tasks.size
        a.store.flush(); File(a.home, "planner.json").delete(); File(a.home, "planner.spare.json").delete()
        val s = Store(c.activity, a.home); val again = Cloud(c.activity, s, object : Cloud.Keys { override val can = true; override suspend fun pass(email: String, fresh: Boolean) = "phone" }, google, a.home)
        assertEquals(0, s.data.tasks.size); run { again.round() }; assertEquals(n, s.data.tasks.size)
    }
    @Test fun looks() {
        call("/_pass"); open()
        val a = Phone("a"); ui.cloud = a.cloud
        act { go("settings") }; shot("cloud-out")
        run { Phone("b").cloud.joined("phone"); a.cloud.joined("phone") }; act { }; shot("cloud-in")
    }
}
