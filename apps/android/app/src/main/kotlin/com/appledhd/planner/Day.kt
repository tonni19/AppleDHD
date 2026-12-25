package com.appledhd.planner

import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*

// One day in full: what is on it as a list or as hours, a line to add to it in your own words, what it cost and whether the cycle touched it.

// ------------------------------------------------------------ carrying a task to another day
/** Held for a moment, it comes along under the finger. [on] is the day it is shown on, which is not the day it began when it lasts for several. */
fun Modifier.carried(ui: Ui, t: PlanTask, on: String): Modifier = if (t.fixed) this else composed {
    val hand = LocalHapticFeedback.current
    var own by remember { mutableStateOf<LayoutCoordinates?>(null) }
    val task by rememberUpdatedState(t)
    onGloballyPositioned { own = it }.pointerInput(t.id, on) {
        fun end(drop: Boolean) { val c = ui.carry; ui.carry = null; val to = c?.over?.substringAfter('|'); if (drop && to != null && to != on) ui.move(task.id, task.date, Days.add(task.date, Days.between(on, to))) }
        detectDragGesturesAfterLongPress(
            onDragStart = { at -> hand.performHapticFeedback(HapticFeedbackType.LongPress); ui.carry = Carry(task, on).also { it.at = (own?.positionInRoot() ?: Offset.Zero) + at } },
            onDrag = { change, by -> change.consume(); ui.carry?.let { c -> c.at += by; c.over = ui.targets.entries.firstOrNull { it.value.contains(c.at) }?.key } },
            onDragEnd = { end(true) }, onDragCancel = { end(false) },
        )
    }
}
/** A day that takes what is dropped on it. [place] tells apart two calendars that show the same day. */
fun Modifier.takes(ui: Ui, place: String, date: String) = composed { val key = "$place|$date"; DisposableEffect(key) { onDispose { ui.targets.remove(key) } }; onGloballyPositioned { ui.targets[key] = it.boundsInRoot() } }
fun Ui.over(place: String, date: String) = carry?.over == "$place|$date"

// ------------------------------------------------------------ a row
@Composable fun Ui.TaskRow(t: PlanTask, on: String, delete: Boolean = false, sort: Boolean = false, up: Boolean = false, down: Boolean = false, small: Boolean = false, carry: Boolean = false) {
    val c = catOf(t.cat)
    val flat = t.done || t.fixed
    val step = if (t.done) null else Rules.nextStep(t)
    val lit = focused != null && Rules.rowId(t.id).first == Rules.rowId(focused!!).first
    val see = remember { BringIntoViewRequester() }
    if (lit) LaunchedEffect(focused) { see.bringIntoView() }
    val sign: @Composable (String, String) -> Unit = { icon, says -> Box(Modifier.semantics { contentDescription = says }) { Sign(icon, 12, C.said, weight = 2.8f) } }
    Across(if (small) 9 else 11, Modifier.fillMaxWidth().then(if (carry) Modifier.carried(this, t, on) else Modifier).bringIntoViewRequester(see).sticker(if (flat) C.sunk else C.paper, 20, if (lit) 4 else if (flat) 0 else 2, if (flat) null else lift, if (lit) C.glow else C.edge).padding(12.dp, 10.dp, 12.dp, 11.dp)) {
        // What happens by itself has nothing to tick: a mark, not a ring waiting for one.
        if (t.fixed) Box(Modifier.size(34.dp), Alignment.Center) { Sign("calendar", 21, C.said) } else Tick(t.done, "mark ${t.title} as ${if (t.done) "not done" else "done"}", c) { toggle(t) }
        Down(2, Modifier.weight(1f).tap(null, quiet = true, radius = 10) { editTask(t.id, t.date) }) {
            T(t.title, F.Strong, 15.5, if (t.done) C.said else C.word, wrap = !small, lines = 2, struck = t.done)
            Flow(7) {
                Across(4) { if (t.due) Sign("flag", 12, C.said, weight = 2.8f) else if (t.time != null) Sign("clock", 12, C.said, weight = 2.8f); T(Say.whenIs(t, on) + if (t.session == null) "" else " · planned time", F.Text, 12.5, C.said) }
                if (!t.fixed && c != Green) T(c.name, F.Strong, 12.5, if (t.done) C.said else c.ink)
                if (t.steps.isNotEmpty()) Across(4) { Sign("checklist", 12, C.said, weight = 2.8f); T("${t.steps.count { Rules.stepDone(t, it) }} of ${t.steps.size}", F.Text, 12.5, C.said) }
                t.repeat?.let { sign("refresh", "repeats ${Say.repeats(it, t.date)}") }
                if (!t.note.isNullOrEmpty()) sign("note", t.note!!)
                if (t.remind != null) sign("bell", "reminder set")
            }
            if (step != null) Aside("next: ${step.text}", 15)
        }
        if (sort) Across(5) { for ((dir, can) in listOf(-1 to up, 1 to down)) IconBtn(if (dir < 0) "chevronUp" else "chevronDown", "move ${t.title} ${if (dir < 0) "up" else "down"}", drawn = 16, radius = 13, on = can) { store.act { moveTask(t.id, dir, on) } } }
        else if (delete) Bin("delete ${t.title}") { remove(t) }
    }
}

// ------------------------------------------------------------ the day
@Composable fun Ui.DayPage(date: String) = Screen("day", wash(Brand), { Header(if (date == today) "today · ${Days.prettyFull(date)}" else Days.prettyFull(date), "everything on this day", Brand, back, "today") }, 720) { DayBody(date, false) }
@Composable fun Ui.DayCard(headless: Boolean = false) = Stand(Modifier.mark(this, "today"), pad = PaddingValues(13.dp, 13.dp, 13.dp, 14.dp)) { DayBody(shownDay, true, headless) }
/** A small heading between the rows of a day. */
@Composable private fun Between(text: String) = T(text, F.Hand, 17, C.said, Modifier.padding(top = 5.dp), head = true)

@Composable private fun Ui.DayBody(date: String, beside: Boolean, headless: Boolean = false) = Down(13) {
    fun to(d: String) { if (!beside) stack = stack.dropLast(1) + Place("day", d); chose(d) }
    val all = Rules.on(D.tasks, date)
    val at = if (date == today) min else 0
    fun past(t: PlanTask) = t.done || Plan.goneBy(t, date, today, at)
    val still = all.filter { !past(it) }
    val loose = still.filter { it.time == null || it.due }
    val timed = still.filter { it.time != null && !it.due }.sortedBy { it.time }
    val gone = all.filter(::past)
    val left = all.count(Rules::open)
    val dow = Days.LONG[Days.dow(date)]
    val word = Days.word(date, today)
    if (!headless) Across(8) {
        IconBtn("chevronLeft", "previous day", drawn = 18, bg = C.pale) { to(Days.add(date, -1)) }
        if (beside) Down(0, Modifier.weight(1f), Alignment.CenterHorizontally) { T(word, F.Show, 25, tall = 1.12f, head = true); Aside("${if (word == dow) "" else "$dow, "}${Days.of(date).dayOfMonth} ${Days.MONTHS[Days.of(date).monthValue - 1]}${if (date.take(4) == today.take(4)) "" else " ${date.take(4)}"}", 16.5) }
        else DateField(date, "jump to a date", Modifier.weight(1f), tall = 44) { if (it != null) to(it) }
        IconBtn("chevronRight", "next day", drawn = 18, bg = C.pale) { to(Days.add(date, 1)) }
    }
    if (!beside && date != today) ChipBtn("back to today", C.redSoft, C.redInk) { to(today) }
    QuickAdd(date)

    val sort = sorting && loose.size > 1 && !hourly
    Across(8) {
        T(if (left > 0) "$left to go" else if (all.isNotEmpty()) "all done" else "nothing yet", F.Show, 17, m = Modifier.weight(1f), head = true)
        if (!hourly && loose.size > 1) if (sort) IconBtn("check", "done sorting", bg = Green.soft, ink = Green.ink, radius = 14) { sorting = false } else Quiet("sort", "put them in another order") { sorting = true }
        Segments(hourly, Triple(false, "list", "show the day as a list"), Triple(true, "hours", "show the day as hours")) { hourly = it }
    }
    if (sort) Aside("the one on top gives this day its colour in the calendar", wrap = true)
    if (hourly) Lay(radius = 20, pad = PaddingValues(4.dp, 8.dp, 10.dp, 12.dp), lifted = false) { Hours(listOf(date)) }
    else if (all.isEmpty()) Empty("nothing here yet", "type it above, or press + for every option")
    else Down(9) {
        val both = loose.isNotEmpty() && timed.isNotEmpty()
        if (both) Between("any time")
        for ((i, t) in loose.withIndex()) key(t.id) { TaskRow(t, date, true, sort, i > 0, i < loose.lastIndex, beside, true) }
        if (both) Between("by the clock")
        for (t in timed) key(t.id) { TaskRow(t, date, true, small = beside, carry = true) }
        if (gone.isNotEmpty() && still.isNotEmpty()) Between(if (gone.any { !it.done }) "done, or gone by" else "${gone.size} done")
        for (t in gone) key(t.id) { TaskRow(t, date, true, small = beside, carry = true) }
    }

    val pace = Rules.perDay(D.budget, date)
    fun m(n: Double) = Rules.money(n, S.currency)
    if (S.shows("budget") && pace > 0) {
        val spends = D.spends.filter { it.date == date }
        val spent = spends.sumOf { it.amount }
        Down(8) {
            Section("spending", Plum.ink, Modifier.padding(top = 6.dp))
            Lay(radius = 22, pad = PaddingValues(14.dp, 11.dp)) { Down(0) { T(if (spent > 0) "${m(spent)} spent" else "nothing logged", F.Strong, 17, Plum.ink); Aside(if (spent <= 0) "daily pace is ${m(pace)}" else if (spent > pace) "${m(spent - pace)} over your daily pace" else "${m(pace - spent)} under your daily pace", 15, Plum.ink) } }
            for (s in spends) key(s.id) { Lay(radius = 16, pad = PaddingValues(12.dp, 3.dp), lifted = false) { Across(10) { T(m(s.amount) + (s.label?.let { " · $it" } ?: ""), F.Strong, 14.5, C.word, Modifier.weight(1f)); Bin("delete spend of ${m(s.amount)}") { store.act("spend deleted") { deleteSpend(s.id) } } } } }
        }
    }
    val notes = D.budgetNotes.filter { it.date == date }
    if (S.shows("budget") && notes.isNotEmpty()) Down(7) { for (n in notes) Lay(radius = 16, lifted = false) { Across(9) { Dot(13, if (n.done) Green.color else Plum.color); T(n.text, F.Strong, 14, if (n.done) C.said else C.word, wrap = true, struck = n.done) } } }
    if (S.shows("cycle")) Down(8) {
        val future = date > today
        val starts = D.periods.firstOrNull { it.start == date }
        val ends = D.periods.firstOrNull { it.end == date }
        val canEnd = ends != null || !future && Rules.endingOn(D.periods, date) != null
        Section("cycle on this day", Rose.ink, Modifier.padding(top = 6.dp))
        val way: @Composable RowScope.(Boolean, Boolean, String, () -> Unit) -> Unit = { on, can, text, act ->
            val ink = if (on) Rose.onSolid else Rose.ink
            Row(Modifier.weight(1f).tap(text, can, on, radius = 18, act = act).heightIn(50.dp).pad(if (on) Rose.color else Rose.soft, 18, can), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { if (text == "started here") Art("cycle", 19, deep = 0f) else Sign("check", 14, ink, weight = 3f); T(text, F.Show, 14, ink) }
        }
        Across(9) {
            way(starts != null, !future, "started here") { if (starts != null) store.act("period removed") { deletePeriod(starts.id) } else store.act("period logged") { startPeriod(Saved.newId(), date, today) } }
            way(ends != null, canEnd, "ended here") { if (ends != null) store.act("end taken back") { reopenPeriod(ends.id) } else store.act("period ended") { endPeriod(date) } }
        }
        val says = if (starts != null || ends != null) "press it again if that was not right" else cycleDays[date]?.let { if (it) "a cycle day" else "expected around now. log it when it starts" }
        if (says != null) Aside(says, 15, Rose.ink, wrap = true)
    }
}

// ------------------------------------------------------------ adding in your own words
val Heard.found get() = date != null || time != null || cat != null || repeat != null || due || effort != null || someday
/** What was understood from the words, as chips, so nothing is filed somewhere surprising. */
@Composable fun Ui.HeardChips(h: Heard) {
    val one: @Composable (String, androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color) -> Unit = { text, bg, ink -> Chip(text, bg, ink, 12.5) }
    val day = h.date?.let { Days.relative(it, today) + (h.endDate?.let { e -> " to ${Days.pretty(e)}" } ?: "") } ?: ""
    if (h.due) one("due $day${h.time?.let { " ${Days.clock(it)}" } ?: ""}".replace("  ", " ").trim(), Danger.soft, Danger.ink)
    else { if (day != "") one(day, C.pale, C.said); h.time?.let { one(if (h.endTime == null) Days.clock(it) else Days.timeRange(it, h.endTime!!), C.pale, C.said) } }
    h.effort?.let { one("about ${Days.howLong(it)}", C.paper, C.said) }
    h.repeat?.let { one(Say.repeats(it, h.date ?: today), Green.soft, Green.ink) }
    if (h.someday) one("some day", Plum.soft, Plum.ink)
    h.cat?.let { one(catOf(it).name, catOf(it).soft, catOf(it).ink) }
}
fun Ui.addHeard(h: Heard, on: String) {
    val date = h.date ?: on
    val id = Saved.newId()
    val remind = if (h.time != null && !h.someday) S.remindBy else null
    store.act { addTask(id, Draft(title = h.title, cat = h.cat ?: "mild", date = date, time = h.time, repeat = h.repeat, endDate = h.endDate, endTime = h.endTime, due = h.due, effort = h.effort, someday = h.someday, remind = remind), date) }
    if (h.someday) tell("kept for some day") else if (h.due && h.effort != null) tell("added, due ${Days.relative(date, today)}", "find time") { findTime(id) } else if (date != on) tell("added to ${Days.relative(date, today)}", "show me") { openDay(date) }
    if (remind != null) askForReminders()
}
/** One line to add a task the way you would say it. With nothing typed, the button opens the whole form. */
@Composable private fun Ui.QuickAdd(date: String) {
    var text by remember { mutableStateOf("") }
    val h = remember(text, today) { Words.read(text, today) }
    fun add() { if (text.isBlank()) editTask(null, date) else if (h.title != "") { text = ""; addHeard(h, date) } }
    Down(8) {
        Across(8) { Field(text, "try “gym friday 5-6pm”", "add a task in your own words", Modifier.weight(1f), 46, F.Text, 15, 16, enter = ::add) { text = it }; IconBtn("plus", "add it, or press with nothing typed for all the options", size = 46, drawn = 19, bg = C.red, ink = C.onRed, radius = 16, act = ::add) }
        if (text.isNotBlank() && h.found) Flow(6) { Sign("calendar", 15, C.said); HeardChips(h) }
    }
}
