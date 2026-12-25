package com.appledhd.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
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
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.appledhd.planner.core.*
import kotlin.math.ceil
import kotlin.math.roundToInt

// One day or several as hours, with everything drawn as long as it takes. Time you can see is time you can judge: an hour is always the same height, the line shows where the day has got to, and the gaps are as visible as the plans.
// Held for a moment, a block can be carried to another time or day; held at its lower edge, it is pulled longer or shorter.

private const val SNAP = 15
private val GUTTER = 46.dp

private fun Ui.putAt(id: String, from: String, to: String, min: Int) = store.act("moved to ${if (to == today) "" else Say.day(to, today) + ", "}${hourOf(min)}") { moveTaskToDay(id, from, to, Saved.newId(), Shape.toClock(min)) }
private fun Ui.pull(t: PlanTask, minutes: Int) = store.act("now ${Days.howLong(minutes)} long") { setTaskLength(t.id, t.date, minutes, Saved.newId()) }
private class Held(val key: String, val block: Block, val col: Int, val pull: Boolean) { var at by mutableStateOf(Offset.Zero) }

/** [above]: what stands over it on the page, for one that has to fit the screen. Without it an hour has one fixed height. */
@Composable fun Ui.Hours(days: List<String>, above: Int? = null) {
    val several = days.size > 1
    val now = min
    val hasNow = today in days
    val plan = days.map { Plan.blocks(D.tasks, it) to Plan.loose(D.tasks, it) }
    val every = plan.flatMap { it.first }
    // Your own day, and as much more as holds the plans outside it. Being up at three in the morning is no reason to draw five empty hours.
    val whole = (every.map { it.start } + Shape.toMin(S.dayStart)).min() / 60
    val last = ceil((every.map { it.end } + Shape.toMin(S.dayEnd)).max() / 60.0).toInt()
    // Today on its own opens at the hour it is. What went before is one press up, not a page to scroll past.
    val lately = maxOf(0, now / 60 - 1) * 60
    val from = (every.filter { it.end > lately }.map { it.start } + lately).min() / 60
    val trim = !several && hasNow && from - whole >= 2 && last - from >= 3
    val early = "morning" in open
    val first = if (trim && !early) from else whole
    val most = plan.maxOf { it.second.size }
    val hour = if (above != null) ((roomBelow(above) - 66 - (if (most > 0) most * 32 + 13 else 0) - 34) / (last - first)).coerceIn(34f, 56f) else 60f
    fun y(m: Int): Dp = ((m - first * 60) / 60f * hour).dp
    val tall = y(last * 60)
    val inView = hasNow && now in first * 60..last * 60

    Column {
        if (several) Row(Modifier.padding(start = GUTTER, bottom = 6.dp)) {
            for (d in days) {
                val on = d == shownDay
                Column(Modifier.weight(1f).padding(horizontal = 3.dp).takes(this@Hours, "hours", d).tap(Days.prettyFull(d), chosen = on, still = true, radius = 16) { chose(d) }.fillMaxWidth().height(60.dp).then(if (on) Modifier.sticker(C.paper, 16, 2.5, lift, C.ink) else Modifier), Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { Aside(Days.SHORT[Days.dow(d)], 15.5, if (on) C.title else C.said); DayMark(d.substring(8).toInt(), on, d == today, 32, 16, F.Show) }
            }
        }
        if (most > 0) {
            Row(Modifier.padding(bottom = 6.dp)) { Aside("any time", 14, m = Modifier.width(GUTTER).padding(top = 6.dp, end = 2.dp), wrap = true); for ((i, d) in days.withIndex()) Down(4, Modifier.weight(1f).padding(horizontal = if (several) 3.dp else 0.dp)) { for (t in plan[i].second) key(t.id) { LooseRow(t, d, several) } } }
            Dotted(0.3f, Modifier.padding(vertical = 4.dp))
        }
        if (trim) Link(if (early) "hide what went by" else "earlier today", if (early) "chevronDown" else "chevronUp", Modifier.padding(start = GUTTER - 8.dp)) { unfold("morning") }

        val hair = C.hair
        var held by remember { mutableStateOf<Held?>(null) }
        BoxWithConstraints(Modifier.fillMaxWidth().padding(top = 9.dp, bottom = 6.dp).height(tall)) {
            val wide = (maxWidth - GUTTER) / days.size
            for (h in first..last) {
                Box(Modifier.offset(GUTTER, y(h * 60) - 1.dp).width(maxWidth - GUTTER).height(2.dp).background(hair))
                if (!inView || kotlin.math.abs((y(h * 60) - y(now)).value) >= 15) T(hourOf(h * 60).replace(":00", ""), F.Text, 11.5, C.said, Modifier.offset(0.dp, y(h * 60) - 8.dp).width(GUTTER - 8.dp), align = TextAlign.End, snug = true)
            }
            for ((i, d) in days.withIndex()) {
                // An empty stretch: pressing it adds something there.
                Box(Modifier.offset(GUTTER + wide * i).width(wide).fillMaxHeight().background(if (several && d == shownDay) C.paper.copy(alpha = 0.7f) else Color.Transparent).drawBehind { if (i > 0) drawRect(hair, Offset.Zero, Size(2.dp.toPx(), size.height)) }
                    .semantics { contentDescription = "add something on ${Days.prettyFull(d)}"; onClick { editTask(null, d, Shape.toClock(minOf(1410, maxOf(now, first * 60) / 30 * 30))); true } }
                    .pointerInput(d, first, hour) { detectTapGestures { p -> editTask(null, d, Shape.toClock(minOf(1410, (first * 60 + (p.y.toDp().value / hour * 60)).toInt() / 30 * 30))) } })
                for (b in plan[i].first.filter { it.end > first * 60 }) key(b.key) {
                    val gap = if (several) 2.dp else 4.dp
                    val lane = wide / b.lanes
                    val top = y(maxOf(b.start, first * 60))
                    val high = maxOf(22.dp, y(b.end) - top - 3.dp)
                    Movable(b, i, days, several, first, last, hour, wide, now, held, { held = it }, Modifier.offset(GUTTER + wide * i + lane * b.lane + gap, top + 1.dp).size(lane - gap * 2, high))
                }
            }
            if (inView) {
                Box(Modifier.offset(GUTTER + wide * days.indexOf(today), y(now) - 1.5.dp).width(wide).height(3.dp).background(C.red, RoundedCornerShape(2.dp)))
                Box(Modifier.offset(0.dp, y(now) - 9.dp).width(GUTTER - 5.dp), Alignment.CenterEnd) { T(hourOf(now).dropLast(3), F.Strong, 11, C.onRed, Modifier.background(C.red, RoundedCornerShape(6.dp)).padding(4.dp, 1.dp), tall = 1.3f, snug = true) }
            }
            // Where it would land, drawn as it will be.
            held?.let { h ->
                val (col, start, end) = h.landing(days.size, first, last, hour, wide, LocalDensity.current.density)
                val high = maxOf(22.dp, y(end) - y(start) - 3.dp)
                BlockView(h.block.copy(start = start, end = end, guessed = false), high, several, false, true, Modifier.zIndex(2f).offset(GUTTER + wide * col + 3.dp, y(start) + 1.dp).size(wide - 6.dp, high))
            }
        }
    }
}
private fun Held.landing(days: Int, first: Int, last: Int, hour: Float, wide: Dp, density: Float): Triple<Int, Int, Int> {
    val by = ((at.y / density / hour * 60) / SNAP).roundToInt() * SNAP
    val b = block
    if (pull) return Triple(col, b.start, (b.end + by).coerceIn(b.start + SNAP, 1440))
    val start = ((b.start + by) / SNAP * SNAP).coerceIn(first * 60, last * 60 - SNAP)
    return Triple((col + (at.x / density / wide.value).roundToInt()).coerceIn(0, days - 1), if (by == 0) b.start else start, (if (by == 0) b.start else start) + b.end - b.start)
}
@Composable private fun Ui.Movable(b: Block, col: Int, days: List<String>, several: Boolean, first: Int, last: Int, hour: Float, wide: Dp, now: Int, held: Held?, hold: (Held?) -> Unit, m: Modifier) {
    val d = days[col]
    val t = b.task
    val hand = LocalHapticFeedback.current
    var own by remember { mutableStateOf<Held?>(null) }
    fun shift(by: Int): Boolean { putAt(t.id, t.date, d, (b.start + by).coerceIn(0, 1440 - SNAP)); return true }
    val drag = if (b.tail) Modifier else Modifier.pointerInput(b, days, hour, wide) {
        fun end(drop: Boolean) {
            val h = own ?: return
            own = null; hold(null)
            val (c, start, stop) = h.landing(days.size, first, last, hour, wide, density)
            if (drop) if (h.pull) { if (stop != b.end) pull(t, stop - b.start) } else if (c != col || start != b.start) putAt(t.id, t.date, days[c], start)
        }
        detectDragGesturesAfterLongPress(
            onDragStart = { at -> hand.performHapticFeedback(HapticFeedbackType.LongPress); own = Held(b.key, b, col, size.height > 34.dp.toPx() && at.y > size.height - 16.dp.toPx()).also(hold) },
            onDrag = { change, by -> change.consume(); own?.let { it.at += by } }, onDragEnd = { end(true) }, onDragCancel = { end(false) },
        )
    }
    // The same without a finger to hold it: a screen reader offers these by name.
    val says = if (b.tail) Modifier else Modifier.semantics { customActions = listOf(CustomAccessibilityAction("15 minutes earlier") { shift(-SNAP) }, CustomAccessibilityAction("15 minutes later") { shift(SNAP) }, CustomAccessibilityAction("15 minutes longer") { pull(t, b.end - b.start + SNAP); true }) }
    BlockView(b, 0.dp, several, d < today || d == today && b.end <= now, false, m.then(says).then(drag).alpha(if (held != null && held === own) 0.35f else 1f), d)
}

/** One thing in the hours. What happens by itself is drawn as paper, what needs doing as a sticker. */
@Composable private fun Ui.BlockView(b: Block, high: Dp, narrow: Boolean, past: Boolean, held: Boolean, m: Modifier, on: String = "") = BoxWithConstraints(m) {
    val h = maxHeight.value
    val t = b.task
    val c = catOf(t.cat)
    val small = h < 42
    val ink = if (t.done) C.said else C.word
    val start = hourOf(b.start)
    val times = if (b.tail) "until ${Days.clock(t.endTime!!)}" else if (b.guessed) start else Days.timeRange(Shape.toClock(b.start), Shape.toClock(b.end))
    val quiet = t.done || t.fixed
    val r = if (h < 34) 9 else 14
    val lit = focused != null && Rules.rowId(focused!!).first == Rules.rowId(t.id).first
    val line = if (t.session != null) c.color else if (lit) C.red else if (quiet) C.hair else mix(c.color, 0.45f, c.soft)
    // A narrow column has room for a tick only under the title, beside the time.
    val ticks = !t.fixed && !b.tail && !held && (if (narrow) h >= 58 && b.lanes == 1 else h >= 26)
    val see = remember { BringIntoViewRequester() }
    if (lit) LaunchedEffect(focused) { see.bringIntoView() }
    val shape = RoundedCornerShape(r.dp)
    Box(Modifier.fillMaxSize().bringIntoViewRequester(see).then(if (held) Modifier.falls(Offset(4f, 5f), r.dp, C.shade) else Modifier).clip(shape).background(if (quiet) C.sunk else c.soft).alpha(if (past && t.fixed && !t.done) 0.9f else 1f)
        .then(if (t.session != null) Modifier.drawBehind { val w = 2.dp.toPx(); drawRoundRect(line, Offset(w / 2, w / 2), Size(size.width - w, size.height - w), CornerRadius(r.dp.toPx()), Stroke(w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(w * 3, w * 2)))) } else Modifier.border(if (lit) 3.dp else 2.dp, line, shape))
        .tap("${t.title}, $times", quiet = true, radius = r) { editTask(t.id, t.date) }) {
        Box(Modifier.width(if (narrow) 4.dp else 6.dp).fillMaxHeight().background(if (quiet) C.faint else c.color))
        val room = if (ticks && !narrow) (if (small) 32 else 40).dp else 4.dp
        if (small) Row(Modifier.fillMaxSize().padding(start = if (narrow) 8.dp else 13.dp, end = room), Arrangement.spacedBy(7.dp), Alignment.CenterVertically) { T(t.title, F.Strong, if (narrow) 12 else 13.5, ink, Modifier.weight(1f), tall = 1.15f, struck = t.done); if (!narrow) T(times, F.Text, 12, if (t.done) C.said else C.title) }
        else Column(Modifier.padding(start = if (narrow) 9.dp else 15.dp, top = if (narrow) 3.dp else 5.dp, end = room)) {
            T(t.title, F.Strong, if (narrow) 12.5 else 14.5, ink, lines = maxOf(1, ((h - 24) / 17).toInt()), tall = 1.2f, struck = t.done)
            T(if (narrow) if (b.tail) times else start else times + (if (!b.guessed && !b.tail) " · ${Days.howLong(b.end - b.start)}" else "") + if (t.session != null) " · planned time" else "", F.Text, if (narrow) 11 else 12.5, if (t.done) C.said else C.title)
            if (!narrow && t.steps.isNotEmpty() && h > 74) Aside("${t.steps.count { Rules.stepDone(t, it) }} of ${t.steps.size} steps", 14.5)
        }
        if (ticks) { val s = if (narrow) 18 else if (small) 20 else 27; Box(Modifier.align(if (small) Alignment.CenterEnd else if (narrow) Alignment.BottomEnd else Alignment.TopEnd).padding(if (narrow) PaddingValues(end = 4.dp, bottom = 5.dp) else if (small) PaddingValues(end = 6.dp) else PaddingValues(top = 7.dp, end = 8.dp))) { Tick(t.done, "mark ${t.title} as ${if (t.done) "not done" else "done"}", c, size = s, line = if (narrow) 2 else 2.5) { toggle(t) } } }
        // The edge to pull by.
        if (!b.tail && h >= 42) Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 3.dp).size(22.dp, 3.dp).background(C.ink.copy(alpha = 0.35f), RoundedCornerShape(2.dp)))
    }
}
/** What has no place in the hours: whenever, all day, several days, or due. */
@Composable private fun Ui.LooseRow(t: PlanTask, date: String, narrow: Boolean) {
    val c = catOf(t.cat)
    val quiet = t.done || t.fixed
    val says = Say.whenIs(t, date).let { if (it == "any time") "" else if (it.startsWith("any time · about ")) "about " + it.removePrefix("any time · about ") else it }
    Across(if (narrow) 4 else 8, Modifier.fillMaxWidth().carried(this, t, date).sticker(if (quiet) C.sunk else c.soft, if (narrow) 9 else 13, 2, ink = if (quiet) C.hair else mix(c.color, 0.45f, c.soft)).padding(horizontal = if (narrow) 5.dp else 8.dp)) {
        if (!t.fixed && !narrow) Tick(t.done, "mark ${t.title} as ${if (t.done) "not done" else "done"}", c, size = 22, line = 2.5) { toggle(t) }
        if (t.due && narrow) Sign("flag", 11, c.ink, weight = 3f)
        Across(8, Modifier.weight(1f).tap(null, quiet = true, radius = 8) { editTask(t.id, t.date) }.heightIn(if (narrow) 28.dp else 42.dp)) { T(t.title, F.Strong, if (narrow) 12 else 14, if (t.done) C.said else C.word, Modifier.weight(1f), struck = t.done); if (!narrow && says != "") T(says, F.Text, 12.5, C.said) }
    }
}
