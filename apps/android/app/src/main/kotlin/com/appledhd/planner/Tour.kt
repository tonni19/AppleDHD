package com.appledhd.planner

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp

// The first walk around: one thing at a time, lifted out of the dimmed screen with a sentence or two about it.

private class Stop(val at: String?, val title: String, val text: String, val round: Int = 24)
private fun Ui.stops() = listOf(
    Stop(null, "hi, welcome to appledhd", "a planner that lives on your own device. let's take a quick look around, one thing at a time. it takes less than a minute."),
    Stop("now", "start here", "one thing to do now, so there is nothing to choose. start it with a timer, put it off, or ask for another.", 32),
    Stop("calendar", "your month", if (dayBeside) "pick any day and it opens next to the month. switch to a week when you want more detail, and hold a task to carry it to another day." else "press any day to see what's on it. the dots are your tasks, and a day takes its colour from whatever sits at the top.", 32),
    Stop("today", if (dayBeside) "the day" else "the rest of today", if (dayBeside) "everything on the day you picked. add to it by typing the way you would say it, like “essay friday 5pm”." else "what is coming, by the clock, with the free time in between. press a circle when something is done.", 32),
    Stop("add", "add anything", "press ${if (labels) "this" else "the apple"} to add a task, an exam or a reminder. type it the way you would say it, like “essay due friday, takes 3 hours”.", if (labels) 26 else 40),
    Stop("tabs", "your other pages", if (side) "goals, cycle, budget and notes each have a page of their own. the one you're on stands out." else "the calendar, two pages you pick yourself, and everything else under more, settings too.", if (side) 24 else 32),
    Stop("streak", "your streak", "do one thing in the app each day, like adding or ticking something off, and your flame keeps growing. a day off does not put it out.", 32),
    Stop("settings", "make it yours", "hide what you don't use and change how it looks. " + if (cloud?.can == true) "sign in there to have the same planner on your computer and tablet." else "everything stays on this device, so back it up now and then from here."),
    Stop(null, "you're all set", "a good first step: add one small thing for today."),
).filter { it.at == null || marks.containsKey(it.at) }

@Composable fun Ui.Tour() {
    val all = stops()
    val i = stop.coerceIn(0, all.lastIndex)
    val s = all[i]
    val begin = i == 0
    val end = i == all.lastIndex
    val r = LocalRoom.current
    val d = LocalDensity.current
    val at = s.at?.let { marks[it] }
    // What lies further down the page is brought up first.
    LaunchedEffect(s.at) { val m = s.at?.let { marks[it] }; val h = with(d) { r.h.toPx() }; if (m != null && m.top > h * 0.5f && s.at in setOf("today", "calendar", "now")) scroll("home").scrollBy(m.top - with(d) { (r.top + 90.dp).toPx() }) else if (m != null && m.top < 0) scroll("home").scrollTo(0) }
    val hole = at?.let { with(d) { val g = 7.dp.toPx(); val e = 4.dp.toPx(); Rect(maxOf(e, it.left - g), maxOf(e, it.top - g), minOf(r.w.toPx() - e, it.right + g), minOf(r.h.toPx() - e, it.bottom + g)) } }?.takeIf { it.width > 0 && it.height > 0 }
    val veil = C.on.veil.copy(alpha = 0.62f); val glow = C.glow
    Canvas(Modifier.fillMaxSize().pointerInput(Unit) { detectTapGestures { } }) {
        if (hole == null) { drawRect(veil); return@Canvas }
        val k = minOf(s.round.dp.toPx(), hole.minDimension / 2)
        drawPath(Path().apply { fillType = PathFillType.EvenOdd; addRect(Rect(Offset.Zero, size)); addRoundRect(RoundRect(hole, CornerRadius(k))) }, veil)
        drawRoundRect(glow, hole.topLeft - Offset(1.5.dp.toPx(), 1.5.dp.toPx()), androidx.compose.ui.geometry.Size(hole.width + 3.dp.toPx(), hole.height + 3.dp.toPx()), CornerRadius(k + 1.5.dp.toPx()), Stroke(3.dp.toPx()))
    }
    Layout({
        key(s.title) { Down(8, Modifier.enter(10.dp, 220).semantics { paneTitle = s.title }.sticker(C.card, 26, 2.5, Offset(4f, 5f), C.ink).pointerInput(Unit) { detectTapGestures { } }.padding(16.dp, 13.dp, 16.dp, 15.dp)) {
            Across(10) { if (begin || end) Art("logo", 42); T(s.title, F.Show, 20, m = Modifier.weight(1f), wrap = true, tall = 1.2f, head = true); if (!end) Link("skip") { finish() } }
            T(s.text, F.Text, 15, C.word, Modifier.padding(bottom = 7.dp), wrap = true, tall = 1.45f)
            if (begin && cloud?.can == true && cloud?.on == false) Link("i have it on another device") { finish(); go("settings"); signIn() }
            Across(9) {
                if (!begin && !end) Row(Modifier.weight(1f).semantics(true) { contentDescription = "step ${i + 1} of ${all.size}" }, Arrangement.spacedBy(4.dp)) { for (k in all.indices) Box(Modifier.size(if (k == i) 16.dp else 7.dp, 7.dp).background(if (k <= i) C.red else C.hair, RoundedCornerShape(4.dp))) } else Spacer(Modifier.weight(1f))
                if (end) Big("look around", C.paper, C.said, tall = 46, size = 14.5, radius = 15) { finish() } else if (!begin) Big("back", C.paper, C.said, Modifier.width(72.dp), 46, 14.5, radius = 15) { stop = i - 1 }
                Big(if (end) "add something" else if (begin) "show me" else "next", C.red, C.onRed, if (end) Modifier else Modifier.width(if (begin) 112.dp else 84.dp), 46, 15, radius = 15) { if (end) { finish(); editTask(null, today) } else stop = i + 1 }
            }
        } }
    }, Modifier.fillMaxSize().padding(start = r.left, end = r.right)) { el, c ->
        val w = c.maxWidth; val h = c.maxHeight
        val gap = 16.dp.roundToPx(); val low = h - r.foot.roundToPx() - 12.dp.roundToPx(); val high = r.top.roundToPx() + 12.dp.roundToPx()
        val p = el[0].measure(Constraints(maxWidth = minOf(430.dp.roundToPx(), w - 32.dp.roundToPx())))
        // Beside a narrow thing, under or over what leaves room for it, and otherwise at the foot.
        val spot = if (hole == null) Offset((w - p.width) / 2f, (h - p.height) / 2f) else {
            val across = (hole.center.x - p.width / 2f).coerceIn(14.dp.toPx(), maxOf(14.dp.toPx(), w - p.width - 18.dp.toPx()))
            val down = (hole.center.y - p.height / 2f).coerceIn(high.toFloat(), maxOf(high.toFloat(), (low - p.height).toFloat()))
            if (hole.width < w * 0.3f && hole.right + gap + p.width < w) Offset(hole.right + gap, down) else if (hole.bottom + gap + p.height < low) Offset(across, hole.bottom + gap) else if (hole.top - gap - p.height > high) Offset(across, hole.top - gap - p.height) else if (hole.right + gap + p.width < w) Offset(hole.right + gap, down) else if (hole.left - gap - p.width > 0) Offset(hole.left - gap - p.width, down) else Offset(across, (low - p.height).toFloat())
        }
        layout(w, h) { p.place(spot.x.toInt(), spot.y.toInt()) }
    }
}
