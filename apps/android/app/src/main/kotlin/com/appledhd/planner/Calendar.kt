package com.appledhd.planner

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*

// The month and the week: tasks by name where there is room for it, by dot where there is not, and any of them can be carried to another day.

private fun monthName(v: Pair<Int, Int>, today: String) = Days.MONTHS[v.second - 1] + if (today.take(4).toInt() == v.first) "" else " ${v.first}"
private fun Ui.says(date: String, n: Int) = "${Days.prettyFull(date)}, ${if (n > 0) many(n, "thing") else "nothing planned"}${cycleDays[date]?.let { if (it) ", cycle day" else ", cycle day expected" } ?: ""}${if (date == today) ", today" else ""}"
/** How much of the screen is left under something that starts this far down the page. */
@Composable fun Ui.roomBelow(above: Int): Float { val r = LocalRoom.current; return (r.h - r.top - r.foot).value - (if (floored) 32 else 8) - 14 - above - if (mode == Mode.TabletWide) 72 else 0 }
/** Seven to a row, as many rows as it takes. */
@Composable fun Seven(n: Int, gap: Int, m: Modifier = Modifier, one: @Composable (Int) -> Unit) = Down(gap, m.fillMaxWidth()) { for (w in 0 until (n + 6) / 7) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(gap.dp)) { for (i in w * 7 until w * 7 + 7) Box(Modifier.weight(1f)) { if (i < n) one(i) } } }
@Composable private fun Ui.WeekNames(gap: Int, size: Number, before: Int = 0) = Row(Modifier.fillMaxWidth().padding(start = before.dp), Arrangement.spacedBy(gap.dp)) { for (w in Days.weekNames(S.weekStart)) Aside(w, size, m = Modifier.weight(1f), align = TextAlign.Center) }
private fun Modifier.dashedLine(color: Color, radius: Int) = drawBehind { val w = 2.dp.toPx(); drawRoundRect(color, Offset(w / 2, w / 2), Size(size.width - w, size.height - w), CornerRadius(radius.dp.toPx()), Stroke(w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(w * 3, w * 2)))) }
/** The mark for the cycle on a day: filled when it was, a ring when it is only expected. */
@Composable private fun Mark(sure: Boolean, m: Modifier) = Dot(9, if (sure) Rose.color else Color.Transparent, m, 2, if (sure) C.ink else Rose.color)

// ------------------------------------------------------------ the large one
/** [rows]: how many tasks a day of the month names; null for as many as fit above the floor. */
@Composable fun Ui.Board(rows: Int?) {
    if (!S.shows("calendar")) return
    val v = view
    val from = Days.weekFrom(shownDay, S.weekStart)
    val to = Days.add(from, 6)
    val a = Days.of(from); val b = Days.of(to)
    val atToday = shownDay == today && (weekly || v == Ui.monthOf(today))
    val title = if (!weekly) if (atToday || mode >= Mode.Desk) "${Days.MONTHS[v.second - 1]} ${v.first}" else monthName(v, today) else if (a.monthValue == b.monthValue) "${a.dayOfMonth} – ${b.dayOfMonth} ${Days.MONTHS[b.monthValue - 1]}" else "${Days.pretty(from)} – ${Days.pretty(to)}"
    fun step(by: Int) { if (weekly) chose(Days.add(shownDay, 7 * by)) else turn(by) }
    val what = if (weekly) "week" else "month"
    Stand(Modifier.mark(this, "calendar").semantics { paneTitle = "calendar" }, pad = PaddingValues(15.dp, 12.dp, 15.dp, 13.dp)) {
        Down(11) {
            Across(10) {
                Art("calendar", 38); T(title, F.Show, 24, m = Modifier.weight(1f), tall = 1.15f, head = true)
                if (!atToday) ChipBtn("today", C.redSoft, C.redInk, size = 14) { toToday() }
                Segments(weekly, Triple(false, "month", "month"), Triple(true, "week", "week")) { weekly = it }
                IconBtn("chevronLeft", "previous $what") { step(-1) }; IconBtn("chevronRight", "next $what") { step(1) }
            }
            if (weekly) WeekRows(from) else { Month(rows); Legend() }
        }
    }
}

/** A week to read: every day with what is on it by its full name. What has an hour comes first with the hour in front, then whatever can be done at any time. */
@Composable private fun Ui.WeekRows(from: String) = Down(5) {
    val by = remember(D.tasks, from) { Rules.inRange(D.tasks, from, Days.add(from, 6)) }
    for (i in 0..6) {
        val d = Days.add(from, i)
        val past = d < today; val isToday = d == today; val chosen = d == shownDay
        val every = by[d].orEmpty()
        fun gone(t: PlanTask) = t.done || Plan.goneBy(t, d, today, min)
        val l = every.sortedWith(compareBy({ gone(it) }, { it.time == null || it.due }, { if (it.due) "" else it.time ?: "" }))
        val left = every.count { !it.done && !it.fixed }
        val says = if (past) (if (every.isEmpty()) "nothing" else "") else if (left > 0) "$left to do" else if (every.any { it.fixed }) "" else "free"
        val held = over("week", d)
        val ink = if (past) C.said else C.title
        Row(Modifier.fillMaxWidth().takes(this@WeekRows, "week", d).sticker(if (held) C.glow else if (isToday) Gold.soft else if (past) Color.Transparent else C.sunk, 18, if (chosen || held) 2.5 else 0, ink = C.ink).padding(8.dp, if (past) 2.dp else 6.dp), Arrangement.spacedBy(8.dp)) {
            Across(7, Modifier.width(104.dp).tap(Days.prettyFull(d) + if (says == "") "" else ", $says", chosen = chosen, still = true, radius = 14) { chose(d) }.heightIn(42.dp)) {
                if (isToday) DayMark(d.substring(8).toInt(), true, true, 30, 17, F.Show) else T("${d.substring(8).toInt()}", F.Show, 17, ink, Modifier.width(30.dp), align = TextAlign.Center)
                Down(0) { T(if (isToday) "today" else Days.SHORT[Days.dow(d)], F.Show, 14.5, ink, tall = 1.15f); if (says != "") Aside(says, 14) }
            }
            Flow(5, Modifier.weight(1f)) { for (t in l) key(t.id, t.date) { InWeek(t, d, gone(t)) } }
            if (!past) Box(Modifier.tap("add something on ${Days.prettyFull(d)}", radius = 14) { editTask(null, d) }.size(42.dp).dashedLine(C.ink.copy(alpha = 0.26f), 14), Alignment.Center) { Sign("plus", 15, C.said, weight = 3f) }
        }
    }
    Aside("press the circle when it is done, press the name to change it, or hold it and carry it to another day", m = Modifier.fillMaxWidth().padding(top = 5.dp), wrap = true, align = TextAlign.Center)
}
/** One thing on a day of the week. What cannot be moved stays quiet, and so does what is done or gone by. */
@Composable private fun Ui.InWeek(t: PlanTask, on: String, dim: Boolean) {
    val c = catOf(t.cat)
    val many = Shape.daysOf(t)
    val quiet = t.fixed || dim
    val time = t.time
    val whenIs = if (many > 1) "day ${Days.between(t.date, on) + 1} of $many" else if (time != null) (if (t.due) "due " else "") + Days.clock(time).replace(":00", "") else if (t.due) "due" else ""
    Across(1, Modifier.alpha(if (dim && !t.done) 0.72f else 1f).carried(this, t, on).sticker(if (quiet) Color.Transparent else C.paper, 14, if (quiet) 0 else 2, if (quiet) null else lift).heightIn(42.dp)) {
        if (t.fixed) Box(Modifier.size(29.dp, 38.dp), Alignment.Center) { Sign("calendar", 15, C.said, weight = 2.6f) }
        else Box(Modifier.tap("mark ${t.title} as ${if (t.done) "not done" else "done"}", quiet = true, radius = 14) { toggle(t) }.size(38.dp, 42.dp), Alignment.Center) { Box(Modifier.size(21.dp).sticker(if (t.done) C.faint else c.soft, 10.5, 2.5, ink = if (t.done) C.faint else c.color), Alignment.Center) { if (t.done) Sign("check", 11, C.paper, weight = 4f) } }
        Across(6, Modifier.weight(1f, false).tap("change ${t.title}", quiet = true, radius = 14) { editTask(t.id, t.date) }.heightIn(42.dp).padding(end = 11.dp)) {
            if (whenIs != "") T(whenIs, F.Strong, 13.5, if (quiet) C.said else C.title)
            T(t.title, if (t.fixed) F.Text else F.Strong, 13.5, if (quiet) C.said else C.word, Modifier.weight(1f, false), wrap = true, struck = t.done)
        }
    }
}

/** What a day needs for its number, for each task under it, and what stands below the month: the key to the colours, the card's edge and the top of the next card. */
private const val TOP = 36
private const val LINE = 23
@Composable private fun Ui.Month(asked: Int?) {
    val v = view
    var cells = Rules.month(v.first, v.second, S.weekStart)
    while (cells.size > 7 && cells.takeLast(7).none { it.inMonth }) cells = cells.dropLast(7)        // a last row that is all next month says nothing
    val share = (roomBelow(96) - 84) / (cells.size / 7) - 5
    val tall = if (asked != null) TOP + LINE * asked else share.toInt().coerceIn(TOP + LINE * 2, TOP + LINE * 5)
    val rows = (tall - TOP) / LINE
    val by = remember(D.tasks, cells) { Rules.inRange(D.tasks, cells[0].key, cells.last().key) }
    val bars = remember(by) { spans(cells, by) }
    Down(5) {
        WeekNames(5, 16)
        Seven(cells.size, 5) { i ->
            // What happens once is what a month is read for. Daily habits and weekly classes are a dot by the number: written out, they would fill every cell with the same words.
            val c = cells[i]
            val all = by[c.key].orEmpty()
            val long = bars[c.key].orEmpty().take(rows)
            val l = Rules.openFirst(all.filter { !Rules.routine(it) && Shape.daysOf(it) == 1 })
            val habits = all.filter(Rules::routine).take(4)
            val room = rows - long.size
            val mark = cycleDays[c.key]
            val chosen = c.key == shownDay
            val some = if (l.size > room) l.take(maxOf(0, room - 1)) else l
            val held = over("month", c.key)
            Box(Modifier.fillMaxWidth().height(tall.dp).takes(this@Month, "month", c.key)) {
                Box(Modifier.matchParentSize().sticker(if (held) C.glow else if (mark == true) Slip.rose else if (chosen) C.paper else if (c.inMonth) Slip.day else Color.Transparent, 14, if (chosen || held) 2.5 else 0, if (chosen) lift else null, C.ink).then(if (mark == false && !chosen) Modifier.dashedLine(Rose.color, 13) else Modifier).tap(says(c.key, all.size), chosen = chosen, still = true, radius = 14) { if (chosen) editTask(null, c.key) else chose(c.key) })
                Column(Modifier.fillMaxWidth().padding(top = 5.dp), Arrangement.spacedBy(2.dp)) {
                    Box(Modifier.fillMaxWidth().height(24.dp).padding(horizontal = 5.dp)) {
                        Across(5, Modifier.fillMaxHeight()) {
                            if (chosen || c.key == today) DayMark(c.day, chosen, c.key == today, 24, 13) else T("${c.day}", F.Strong, 13.5, if (c.inMonth) C.title else C.said, Modifier.padding(start = 5.dp))
                            if (habits.isNotEmpty()) Across(3, Modifier.alpha(if (c.inMonth) 1f else 0.5f)) { for (t in habits) Dot(6, if (t.done) C.faint else catOf(t.cat).color) }
                        }
                        if (mark != null) Mark(mark, Modifier.align(Alignment.CenterEnd).padding(end = 4.dp))
                    }
                    for (t in long) if (t == null) Spacer(Modifier.height(21.dp)) else Span(t, c.key, c.key == t.date || i % 7 == 0, Rules.lastDay(t) == c.key || i % 7 == 6)
                    for (t in some) Named(t, c.key)
                    if (l.size > some.size && room > 0) T("${l.size - some.size} more", F.Strong, 11.5, C.said, Modifier.padding(start = 10.dp))
                }
            }
        }
    }
}
/** Which line each thing that takes several days sits on, week by week, so it runs straight across the days as one bar instead of being a new row in each. */
private fun spans(cells: List<Cell>, by: Map<String, List<PlanTask>>): Map<String, List<PlanTask?>> {
    val all = HashMap<String, List<PlanTask?>>()
    for (week in cells.chunked(7)) {
        val lines = HashMap<String, Int>()
        for (c in week) {
            val row = ArrayList<PlanTask?>()
            fun set(at: Int, t: PlanTask) { while (row.size <= at) row.add(null); row[at] = t }
            fun id(t: PlanTask) = "${t.id}|${t.date}"
            val (old, new) = by[c.key].orEmpty().filter { Shape.daysOf(it) > 1 }.partition { id(it) in lines }
            for (t in old) set(lines.getValue(id(t)), t)
            for (t in new) { val at = row.indexOf(null).let { if (it < 0) row.size else it }; lines[id(t)] = at; set(at, t) }
            if (row.isNotEmpty()) all[c.key] = row
        }
    }
    return all
}
/** One day of something that takes several, reaching over the gap to meet itself in the next. The title is written once a week, where the bar begins. */
@Composable private fun Ui.Span(t: PlanTask, on: String, starts: Boolean, ends: Boolean) {
    val c = catOf(t.cat)
    val a = if (starts) 7.dp else 0.dp; val z = if (ends) 7.dp else 0.dp
    val bg = if (t.done) C.hair else c.solid
    Box(Modifier.fillMaxWidth().height(21.dp).drawBehind { if (!ends) drawRect(bg, Offset(size.width - 1, 0f), Size(5.dp.toPx() + 2, size.height)) }.padding(start = if (starts) 5.dp else 0.dp, end = if (ends) 5.dp else 0.dp).carried(this, t, on).clip(RoundedCornerShape(a, z, z, a)).background(bg).tap("edit ${t.title}", quiet = true, radius = 6) { editTask(t.id, t.date) }.padding(horizontal = 6.dp), Alignment.CenterStart) { if (starts) T(t.title, F.Strong, 12, if (t.done) C.said else c.onSolid, tall = 1.2f, struck = t.done) }
}
/** One task on a day of the month. */
@Composable private fun Ui.Named(t: PlanTask, date: String) {
    val c = catOf(t.cat)
    val planned = t.session != null && !t.done
    Across(4, Modifier.padding(horizontal = 5.dp).fillMaxWidth().height(21.dp).carried(this, t, date).sticker(if (t.done || planned) Color.Transparent else if (t.fixed) C.hair else c.soft, 6, if (planned) 1.5 else 0, ink = c.color).tap("edit ${t.title}", quiet = true, radius = 6) { editTask(t.id, t.date) }.padding(horizontal = 5.dp)) { Dot(6, if (t.done) C.faint else c.color); T(t.title, F.Text, 12, if (t.done) C.said else c.ink, tall = 1.2f, struck = t.done) }
}
/** Only what the colours mean. */
@Composable private fun Ui.Legend() = Flow(13, Modifier.fillMaxWidth(), true) { for (c in listOf(Green, Gold, Danger, Rose).take(if (cycleDays.isNotEmpty()) 4 else 3)) Across(6) { Dot(10, c.color); Aside(c.name, 15) } }

// ------------------------------------------------------------ the small one
@Composable private fun Ui.Arrows() = Across(7) { IconBtn("chevronLeft", "previous month") { turn(-1) }; IconBtn("chevronRight", "next month") { turn(1) } }
@Composable fun Ui.SmallCalendar() {
    if (!S.shows("calendar")) return
    Stand(Modifier.mark(this, "calendar"), pad = PaddingValues(11.dp, 8.dp, 11.dp, 11.dp)) {
        Down(7) { Across(8) { T(monthName(view, today), F.Show, 19, m = Modifier.weight(1f), head = true); if (view != Ui.monthOf(today)) ChipBtn("back to today", C.redSoft, C.redInk) { toToday() }; Arrows() }; Dots(42); selected?.let { Opened(it) }; Legend() }
    }
}
@Composable private fun Ui.Dots(tall: Int) {
    val v = view
    val cells = Rules.month(v.first, v.second, S.weekStart)
    val by = remember(D.tasks, cells) { Rules.inRange(D.tasks, cells[0].key, cells.last().key) }
    Down(3) {
        WeekNames(3, 15)
        Seven(cells.size, 3) { i ->
            // Daily habits keep their dot but never paint a day: a month in one colour says nothing.
            val c = cells[i]
            val all = by[c.key].orEmpty()
            val once = all.filter { !Rules.routine(it) }
            val cat = Rules.lead(once)?.let { catOf(it.cat) }
            val mark = cycleDays[c.key]
            val chosen = c.key == if (side) selected else shownDay
            val isToday = c.key == today
            val bg = if (!c.inMonth) Color.Transparent else cat?.soft ?: if (mark == true) Slip.rose else if (once.isNotEmpty()) C.sunk else Color.Transparent
            val ink = if (!c.inMonth) C.said else cat?.ink ?: if (mark == true) Rose.ink else C.title
            Box(Modifier.takes(this@Dots, "dots", c.key).tap(says(c.key, all.size), chosen = chosen, still = true, radius = 13) { if (side) selected = if (chosen) null else c.key else chose(c.key) }.fillMaxWidth().height(tall.dp)) {
                Column(Modifier.matchParentSize().sticker(if (over("dots", c.key)) C.glow else bg, 13, if (chosen) 2.5 else 0, ink = C.ink), Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                    if (chosen || isToday) DayMark(c.day, chosen, isToday, 25, 13) else T("${c.day}", if (c.inMonth) F.Strong else F.Text, if (c.inMonth) 14.5 else 13.5, ink, tall = 1.3f)
                    Across(2, Modifier.height(6.dp).alpha(if (c.inMonth) 1f else 0.5f)) { for (t in all.filter { Shape.daysOf(it) == 1 }.take(3)) Dot(6, if (t.done) C.ink.copy(alpha = 0.32f) else catOf(t.cat).color) }
                }
                all.firstOrNull { Shape.daysOf(it) > 1 }?.let { t ->
                    val starts = t.date == c.key; val ends = Rules.lastDay(t) == c.key
                    val color = if (t.done) C.ink.copy(alpha = 0.32f) else catOf(t.cat).color
                    Canvas(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = 1.dp).height(4.dp)) { val a = if (starts) 6.dp.toPx() else -2.dp.toPx(); drawRoundRect(color, Offset(a, 0f), Size(size.width - a + if (ends) -6.dp.toPx() else 2.dp.toPx(), size.height), CornerRadius(2.dp.toPx())) }
                }
                if (mark != null) Mark(mark, Modifier.align(Alignment.TopEnd).padding(top = 3.dp, end = 4.dp))
            }
        }
    }
}
/** What opens under the small month for the day that was pressed. */
@Composable private fun Ui.Opened(date: String) = Lay(radius = 22, pad = PaddingValues(12.dp, 10.dp, 12.dp, 12.dp)) {
    val l = Rules.openFirst(Rules.on(D.tasks, date))
    val left = l.count(Rules::open)
    val word = Days.word(date, today)
    Down(9) {
        Across(9) {
            Down(0, Modifier.weight(1f)) { T(if (Days.between(today, date) in -1..1) "$word · ${Days.pretty(date)}" else "$word, ${Days.pretty(date)}", F.Show, 17, tall = 1.2f, head = true); Aside((if (l.isEmpty()) "nothing planned" else if (left > 0) "$left still to do" else "all done") + (cycleDays[date]?.let { if (it) " · cycle day" else " · cycle expected" } ?: ""), 15) }
            if (date != today || side) IconBtn("close", "close this day", drawn = 15, bg = C.sunk) { selected = null }
        }
        for (t in l.take(4)) key(t.id) { TaskRow(t, date, delete = true, carry = true) }
        More(l.size - 4)
        Across(8) { Big("add", C.pale, C.said, Modifier.weight(1f), 44, 14, "plus", 15) { editTask(null, date) }; Big("open day", C.paper, C.said, Modifier.weight(1f), 44, 14, radius = 15) { if (side) openDay(date) else { selected = date; look = "day"; hourly = true } } }
    }
}

// ------------------------------------------------------------ the calendar as a page of its own, on a phone
@Composable fun Ui.CalendarPage() {
    val day = shownDay
    val from = Days.weekFrom(day, S.weekStart)
    val here = if (look == "day") day == today else if (look == "week") from == Days.weekFrom(today, S.weekStart) else view == Ui.monthOf(today) && day == today
    Screen("calendar", wash(Brand), {
        Header(monthName(if (look == "month") view else Ui.monthOf(day), today), null, Brand, null, "calendar", if (look == "day") null else ({ if (look == "month") Arrows() else { IconBtn("chevronLeft", "previous week") { chose(Days.add(day, -7)) }; IconBtn("chevronRight", "next week") { chose(Days.add(day, 7)) } } }))
    }) {
        Down(13) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Segments(look, Triple("month", "month", "month"), Triple("week", "week", "week"), Triple("day", "day", "day")) { look = it; if (it == "day") hourly = true }; if (!here) ChipBtn("today", C.redSoft, C.redInk) { toToday() } }
            when (look) { "month" -> Down(11) { Dots(46); Opened(day); Legend() }; "week" -> WeekList(from); else -> { WeekStrip(from, day); DayCard(true) } }
        }
    }
}
/** Seven days to press between, each with a mark for what is on it. */
@Composable private fun Ui.WeekStrip(from: String, day: String) {
    val by = Rules.inRange(D.tasks, from, Days.add(from, 6))
    Seven(7, 4) { i ->
        val d = Days.add(from, i)
        val on = d == day
        val l = by[d].orEmpty().filter { !it.done && !Rules.routine(it) }
        Column(Modifier.takes(this, "strip", d).tap("${Days.prettyFull(d)}, ${l.size} to go", chosen = on, still = true, radius = 18) { chose(d) }.fillMaxWidth().height(72.dp).then(if (over("strip", d)) Modifier.sticker(C.glow, 18, 2.5, ink = C.ink) else if (on) Modifier.sticker(C.paper, 18, 2.5, lift, C.ink) else Modifier), Arrangement.spacedBy(3.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Aside(Days.SHORT[Days.dow(d)], 14.5, C.title); DayMark(d.substring(8).toInt(), on, d == today, 29, 15.5, F.Show); Across(2, Modifier.height(6.dp)) { for (t in l.take(3)) Dot(6, catOf(t.cat).color) }
        }
    }
}
/** Seven columns do not fit a phone, so a week reads down the page instead. This week starts at today; the days gone by are one press away. */
@Composable private fun Ui.WeekList(from: String) = Down(12) {
    val all = (0..6).map { Days.add(from, it) }
    val by = Rules.inRange(D.tasks, from, all[6])
    val gone = if (today > all[6]) emptyList() else all.filter { it < today }
    val early = "early" in open
    if (gone.isNotEmpty()) Link(if (early) "hide the days gone by" else "earlier this week", if (early) "chevronDown" else "chevronUp", Modifier.offset(x = (-8).dp)) { unfold("early") }
    for (d in all) if (early || d !in gone) key(d) {
        val past = d < today
        val every = by[d].orEmpty()
        val (over, on) = every.partition { it.done || Plan.goneBy(it, d, today, min) }
        val l = if (past) Rules.openFirst(every) else on + over
        val held = over("week", d)
        Down(4, Modifier.takes(this@WeekList, "week", d).then(if (held) Modifier.background(C.glow.copy(alpha = 0.6f), RoundedCornerShape(16.dp)) else Modifier)) {
            Box(Modifier.fillMaxWidth().height(2.5.dp).background(if (d == today) C.red else C.ink.copy(alpha = 0.25f)))
            Across(6) {
                Across(6, Modifier.weight(1f).tap("open ${Days.prettyFull(d)}", quiet = true, radius = 12) { chose(d); look = "day"; hourly = true }.heightIn(44.dp)) { T(Say.day(d, today), F.Show, 17, if (d == today) C.redInk else if (past) C.said else C.word, head = true); Sign("chevronRight", 14, C.said, weight = 3f) }
                if (l.isEmpty()) Aside(if (past) "nothing" else "free")
                if (!past) IconBtn("plus", "add something on ${Days.prettyFull(d)}", drawn = 16) { editTask(null, d) }
            }
            if (l.isNotEmpty()) Down(7) { for (t in l) key(t.id) { TaskRow(t, d, carry = true) } }
        }
    }
}
