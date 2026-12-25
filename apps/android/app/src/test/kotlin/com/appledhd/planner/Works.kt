package com.appledhd.planner

import android.app.AlarmManager
import android.content.Context
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.*
import com.appledhd.planner.core.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File

/** What a person does with it, by pressing what they would press. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = "w411dp-h891dp-hdpi")
class Works : Stage() {
    private fun press(name: String) { c.onAllNodes(hasClickAction() and (hasContentDescription(name) or hasText(name)))[0].apply { try { performScrollTo() } catch (e: AssertionError) { }; if (ui.sheets.isEmpty()) { c.runOnUiThread { ui.scroll(ui.page.name).dispatchRawDelta(if (positionedLow(this)) 200f else 0f) }; c.waitForIdle() } }.performClick(); c.waitForIdle(); c.mainClock.advanceTimeBy(500); c.waitForIdle() }
    /** Behind the bar at the foot, where a finger would have scrolled a little further. */
    private fun positionedLow(n: SemanticsNodeInteraction) = n.fetchSemanticsNode().boundsInRoot.bottom > c.activity.window.decorView.height - 200
    private fun type(name: String, text: String) { c.onAllNodes(hasSetTextAction() and hasContentDescription(name))[0].performTextInput(text); c.waitForIdle() }

    @Test fun adding() {
        open(sample = false)
        press("add a task")
        c.onAllNodes(hasSetTextAction())[0].performTextInput("gym tomorrow 5-6pm"); c.waitForIdle()
        press("add it")
        val t = ui.D.tasks.single()
        assertEquals(listOf("gym", "2026-12-26", "17:00", "18:00"), listOf(t.title, t.date, t.time, t.endTime))
        assertTrue(ui.sheets.isEmpty())
    }
    @Test fun nowCard() {
        open()
        val was = ui.D.tasks.count { it.done }
        press("done"); assertEquals(was + 1, ui.D.tasks.count { it.done })
        press("undo"); assertEquals(was, ui.D.tasks.count { it.done })
        press("start · 10 min"); assertEquals("focus", ui.here.name); assertNotNull(ui.D.timer)
        press("stop here"); assertNull(ui.D.timer)
    }
    @Test fun planning() {
        open(sample = false)
        press("add a task")
        c.onAllNodes(hasSetTextAction())[0].performTextInput("essay due friday, takes 3 hours"); c.waitForIdle()
        press("find time for it")
        assertTrue(ui.sheets.any { it.name != "task" })
        assertTrue(ui.D.tasks.single().sessions.isEmpty())
        c.onAllNodes(hasClickAction() and (hasText("use this plan") or hasText("plan", true)))[0].performClick(); c.waitForIdle()
        assertTrue(ui.D.tasks.single().sessions.isNotEmpty())
    }
    @Test fun spending() {
        open(); act { select("budget") }
        for (k in listOf("4", "0", "plus", "2", "5")) press(k)
        press("log ৳65 for today")
        assertTrue(ui.D.spends.any { it.amount == 65.0 && it.date == ui.today })
    }
    @Test fun notes() {
        open(); val n = ui.D.lists.first { it.kind == "page" }
        act { openNote(n.id) }; type("add a checklist item", "candles"); press("add item")
        assertTrue(ui.D.lists.first { it.id == n.id }.text.contains("candles"))
        press("write"); c.onNode(hasSetTextAction()).performTextReplacement("- one\n- two"); c.waitForIdle(); press("check"); press("one")
        assertEquals(1, Lines.progress(ui.D.lists.first { it.id == n.id }.text, ui.D.lists.first { it.id == n.id }.checked).second)
        press("save as a picture"); c.waitForIdle()
        assertTrue(saved!!.second.size > 5000)
        File(System.getProperty("shots")!!, "note-picture.png").writeBytes(saved!!.second)
    }
    @Test fun files() {
        open(); val was = ui.D
        act { backUp() }; assertTrue(saved!!.first.startsWith("appledhd-backup-2026-12-25"))
        act { go("settings") }
        press("erase everything"); assertEquals(was.tasks.size, ui.D.tasks.size)
        press("press again to erase it all"); assertTrue(ui.D.empty)
        given = "not a planner".toByteArray(); act { restore() }; assertTrue(ui.D.empty)
        given = saved!!.second; act { restore() }
        assertEquals(was.tasks, ui.D.tasks); assertEquals(was.lists, ui.D.lists); assertEquals(was.spends, ui.D.spends); assertEquals(was.periods, ui.D.periods)
    }
    @Test fun oldPlannerComesAlong() {
        val c = c.activity; val s = Sample.make(Settings(), "2026-12-25")
        File(c.filesDir, "planner.json").delete(); File(c.filesDir, "planner.spare.json").delete()
        c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).edit().putString("appledhd.data", Saved.write(s, false)).commit()
        val p = Store(c)
        assertEquals(s.tasks.map { it.title }, p.data.tasks.map { it.title }); assertTrue(File(c.filesDir, "planner.json").exists())
        assertEquals(p.data, Store(c).data)
    }
    @Test fun brokenFile() {
        open(); ui.store.flush(); val was = ui.D; act { store.act { deleteTask(tasks[0].id) } }; ui.store.flush()
        File(c.activity.filesDir, "planner.json").writeText("{ half")
        val s = Store(c.activity); assertEquals("spare", s.problem); assertTrue(s.data.tasks.size >= was.tasks.size - 1)
        assertTrue(c.activity.filesDir.listFiles()!!.any { it.name.startsWith("planner-unreadable") })
    }
    @Test fun reminders() {
        at("2026-12-25T14:20:00")
        val a = c.activity; val s = Store.of(a)
        s.replace(Planner().addTask("a", Draft(title = "gym", date = "2026-12-25", time = "18:00", remind = 10), "2026-12-25"), "x")
        Remind.sync(a.applicationContext)
        val next = shadowOf(a.getSystemService(Context.ALARM_SERVICE) as AlarmManager).scheduledAlarms
        assertEquals(1, next.size)
        assertEquals("17:50", java.time.Instant.ofEpochMilli(next[0].triggerAtMs).atZone(java.time.ZoneId.systemDefault()).toLocalTime().toString())
        s.replace(Planner(), "y"); Remind.sync(a.applicationContext)
        assertEquals(0, shadowOf(a.getSystemService(Context.ALARM_SERVICE) as AlarmManager).scheduledAlarms.size)
    }
    @Test fun versions() {
        val sum = "a".repeat(64)
        fun r(v: String, pre: Boolean = false, name: String = "AppleDHD-$v.apk", d: String = "sha256:$sum") = """{"draft":false,"prerelease":$pre,"body":"- new","assets":[{"name":"$name","digest":"$d","size":5,"browser_download_url":"https://github.com/x"}]}"""
        assertEquals("2.10.0", Updates.newest("[${r("2.9.0")},${r("2.10.0")},${r("3.0.0", true)},${r("4.0.0", d = "")},${r("5.0.0", name = "AppleDHD-Setup-5.0.0.exe")}]", "2.1.0")!!.version)
        assertNull(Updates.newest("[${r("2.1.0")}]", "2.1.0")); assertNull(Updates.newest("[]", "2.1.0"))
        assertTrue(Updates.lines(c.activity, false).isNotEmpty())
    }
    @Test fun nothingYet() { open(sample = false, seen = false); act { }; for (i in 0..8) act { if (touring) stop++ }; act { finish() }; everywhere {} }
    /** Everything that can be pressed has a name and room for a finger. */
    @Test fun fingers() {
        open(); val bad = sortedSetOf<String>()
        everywhere { where ->
            for (n in c.onAllNodes(hasClickAction()).fetchSemanticsNodes()) {
                val d = n.layoutInfo.density.density; val w = n.size.width / d; val h = n.size.height / d
                val name = (n.config.getOrNull(SemanticsProperties.ContentDescription)?.joinToString() ?: n.config.getOrNull(SemanticsProperties.Text)?.joinToString { it.text }).orEmpty()
                if (name.isBlank()) bad += "$where: no name at ${n.positionInRoot}"
                if (w < 40 || h < 40) bad += "$where: ${name.take(30)} is ${w.toInt()} by ${h.toInt()}"
            }
        }
        if (bad.isNotEmpty()) File(System.getProperty("shots")!!, "_small.txt").writeText(bad.joinToString("\n"))
        assertTrue(bad.joinToString("\n"), bad.isEmpty())
    }
    @Test fun turning() { open(); act { openDay("2026-12-26") }; act { fit(Mode.TabletWide) }; assertEquals("home", ui.here.name); assertEquals("2026-12-26", ui.selected); act { select("notes") }; act { fit(Mode.Phone) }; assertEquals("notes", ui.page.name) }
    private fun everywhere(look: (String) -> Unit) {
        for (p in listOf("home", "calendar", "goals", "cycle", "budget", "notes", "more")) { act { select(p) }; look(p) }
        for (v in listOf("week", "day")) { act { select("calendar"); this.look = v; weekly = v == "week" }; look("calendar $v") }
        act { select("home"); go("settings") }; look("settings"); act { select("home"); go("search") }; look("search"); act { select("home"); openDay(today) }; look("day"); act { hourly = true }; look("hours")
        for (l in ui.D.lists) { act { select("notes"); openNote(l.id) }; look("note ${l.kind}") }
        for ((n, f) in listOf<Pair<String, Ui.() -> Unit>>("task" to { editTask(null, today) }, "goal" to { editGoal(null) }, "budget form" to { editBudget() }, "period" to { editPeriod(null) }, "close" to { closeDay() }, "note name" to { nameNote(null) })) { act { select("home"); sheets.clear(); f() }; look(n); act { sheets.clear() } }
    }
}
