package com.appledhd.planner

import com.appledhd.planner.core.*
import androidx.compose.ui.test.onNodeWithText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

private const val PHONE = "w411dp-h891dp-xhdpi"

/** Pictures of every page, at the sizes it ships at. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = PHONE)
class PhoneShots : Stage() {
    @Test fun home() { open(); shot("p-home"); act { scroll("home").dispatchRawDelta(900f) }; shot("p-home-2"); act { scroll("home").dispatchRawDelta(9000f) }; shot("p-home-3") }
    @Test fun pages() { open(); for (p in listOf("calendar", "goals", "cycle", "budget", "notes", "settings", "more", "search")) { act { select("home"); if (p in listOf("settings", "search")) go(p) else select(p) }; shot("p-$p") } }
    @Test fun day() { open(); act { openDay("2026-12-25") }; shot("p-day"); act { hourly = true }; shot("p-hours"); act { select("home"); openNote(D.lists.first { it.kind == "page" }.id) }; shot("p-note"); act { select("notes"); D.lists.firstOrNull { it.kind == "board" }?.let { openNote(it.id) } }; shot("p-board") }
    @Test fun forms() { open(); act { editTask(null, today) }; shot("p-task"); act { sheets.clear(); editGoal(null) }; shot("p-goal"); act { sheets.clear(); editBudget() }; shot("p-budget-form"); act { sheets.clear(); closeDay() }; shot("p-close"); act { sheets.clear(); D.tasks.firstOrNull { it.due && !it.done }?.let { findTime(it.id) } }; shot("p-find") }
    @Test fun rest() { open(); act { startTour() }; shot("p-tour-1"); act { stop = 1 }; shot("p-tour-2"); act { stop = 4 }; shot("p-tour-5"); act { finish(); val r = Rules.on(D.tasks, today).first { !it.done }; begin(r) }; shot("p-focus") }
}

/** The larger arrangements: a tablet upright and on its side, the desk, and a phone on its side. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = "w1340dp-h800dp-land-mdpi")
class LargeShots : Stage() {
    private fun all(k: String) { open(); shot("$k-home"); act { weekly = true }; shot("$k-week"); for (p in listOf("goals", "cycle", "budget", "notes", "settings")) { act { if (p == "settings") go(p) else select(p) }; shot("$k-$p") }; act { select("home"); go("search") }; shot("$k-search"); act { select("home"); editTask(null, today) }; shot("$k-task") }
    @Test fun desk() = all("d")
    @Test fun low() { open("matcha", bars = false); shot("d-matcha"); act { store.set { copy(look = "blueberry") } }; shot("d-blueberry"); act { startTour(); stop = 3 }; shot("d-tour") }
    @Test @Config(qualifiers = "w1180dp-h820dp-land-mdpi") fun wide() = all("w")
    @Test @Config(qualifiers = "w800dp-h1280dp-mdpi") fun tablet() = all("t")
    @Test @Config(qualifiers = "w891dp-h411dp-land-hdpi") fun side() = all("s")
    /** With a section switched off and nothing in the planner, the cards still fill both columns. */
    @Test @Config(qualifiers = "w1534dp-h692dp-land-mdpi") fun hole() {
        open(sample = false) { copy(sections = sections + ("cycle" to false)) }; act { scroll("home").dispatchRawDelta(9000f) }; shot("d-hole")
        fun left(title: String) = c.onNodeWithText(title).fetchSemanticsNode().positionInRoot.x
        assertEquals(left("nothing ahead"), left("no budget set"), 40f); assertEquals(left("no goals yet"), left("no notes yet"), 40f); assertTrue(left("no goals yet") > left("nothing ahead") + 200)
    }
    @Test @Config(qualifiers = "w1534dp-h692dp-land-mdpi") fun short() { open(); shot("d-short") }
}
/** Somebody who needs the letters half as large again. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = PHONE)
class BigLetters : Stage() {
    @Test fun big() { open(big = 1.5f); shot("b-home"); for (p in listOf("calendar", "goals", "budget", "settings")) { act { select("home"); if (p == "settings") go(p) else select(p) }; shot("b-$p") }; act { select("home"); editTask(null, today) }; shot("b-task") }
    @Test @Config(qualifiers = "w360dp-h640dp-xhdpi") fun small() { open(); shot("z-home"); act { select("calendar") }; shot("z-calendar"); act { select("home"); editTask(null, today) }; shot("z-task"); act { sheets.clear(); startTour(); stop = 3 }; shot("z-tour") }
}
