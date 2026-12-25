package com.appledhd.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import kotlinx.coroutines.delay

// Adding or changing a task. Three questions are on the form: what, when, how urgent. Everything else waits behind a button that also says what it holds, so the form is short to look at and still has it all.
// What the title says about the time fills the form in as it is typed, and anything set by hand is never overruled.

private val REMINDS = listOf(null to "none", 0 to "on time", 10 to "10 min", 30 to "30 min", 60 to "1 hour", 1440 to "1 day")
private val REPEATS = listOf(null to "never", "day" to "daily", "week" to "weekly", "month" to "monthly")
private val KINDS = listOf(Triple("time", "at a time", "it starts and ends"), Triple("any", "any time", "just that day"), Triple("due", "due by", "finished before then"), Triple("someday", "some day", "no date yet"))
private val LENGTHS = listOf(15, 30, 60, 120)
private val EFFORTS = listOf(5, 15, 30, 60, 120)
private val WORKS = listOf(60, 120, 240)
private fun kindOf(d: Draft) = if (d.someday) "someday" else if (d.due) "due" else if (d.time != null) "time" else "any"
/** Where something ends that lasts this long, past midnight if need be. */
private fun Draft.lasting(minutes: Int): Draft { val end = Shape.toMin(time ?: "09:00") + minutes; return copy(endTime = Shape.toClock(end), endDate = if (end >= 1440) Days.add(date, end / 1440) else null) }
private fun draftOf(t: PlanTask) = Draft(t.id, t.title, t.cat, t.date, t.time, t.note ?: "", t.remind, t.repeat, t.endDate, t.endTime, t.due, t.effort, t.fixed, t.someday, t.steps)

private class Form(val ui: Ui, val old: PlanTask?, date: String, time: String?) {
    val turn = if (old?.repeat == null) null else Rules.startOf(old, date)
    var b by mutableStateOf(if (old != null) draftOf(old) else Draft(date = date, time = time).let { d -> if (time == null) d else d.lasting(60).let { if (it.endDate == null) it else d.copy(endTime = "23:59") } })
    var hand by mutableStateOf(if (time == null) emptySet() else setOf("time", "date"))
    var words by mutableStateOf(old == null)
    var folds by mutableStateOf(setOfNotNull("steps".takeIf { b.steps.isNotEmpty() }, "note".takeIf { b.note != "" }))
    var step by mutableStateOf("")
    var own by mutableStateOf(b.effort?.takeIf { it !in WORKS }?.let { Rules.num(it / 60.0) } ?: "")
    val heard by derivedStateOf { if (old != null) null else Words.read(b.title, ui.today).takeIf { it.found } }
    /** The form as it stands: what was set, and what the words say about the fields nobody has set by hand. */
    val now by derivedStateOf {
        var x = b
        fun free(k: String) = k !in hand
        val h = if (words) heard else null
        if (h != null) {
            fun clock(a: String?, z: String?) { if (free("time")) x = x.copy(time = a); if (free("endTime")) x = x.copy(endTime = z) }
            if (h.someday) { if (free("someday")) x = x.copy(someday = true); clock(null, null); if (free("endDate")) x = x.copy(endDate = null) }
            if (h.date != null) { if (free("date")) x = x.copy(date = h.date!!); if (free("endDate")) x = x.copy(endDate = h.endDate); clock(h.time, h.endTime) } else if (h.time != null) clock(h.time, h.endTime)
            if (h.due) { if (free("due")) x = x.copy(due = true); if (free("endDate")) x = x.copy(endDate = null); if (free("endTime")) x = x.copy(endTime = null) }
            if (h.effort != null) { if (free("effort")) x = x.copy(effort = h.effort); if (!h.due && h.date == null && h.time == null) clock(null, null) }
            if (h.repeat != null && free("repeat")) x = x.copy(repeat = h.repeat)
            if (h.cat != null && free("cat")) x = x.copy(cat = h.cat!!)
        }
        // Something with a time gets the usual reminder unless it was given another.
        if (old != null || !free("remind")) x else x.copy(remind = if (x.time != null && !x.someday) ui.S.remindBy else null)
    }
    /** Once a field is set by hand the rest stay as they were shown, so nothing else jumps. */
    fun set(vararg keys: String, f: Draft.() -> Draft) { val n = now.f(); b = n.copy(title = b.title, remind = if ("remind" in keys || "remind" in hand) n.remind else b.remind); hand = hand + keys }
    fun pick(k: String) {
        if (k == kindOf(now)) return
        val all = arrayOf("someday", "due", "time", "endTime", "endDate", "repeat", "fixed")
        when (k) {
            "someday" -> set(*all) { copy(someday = true, due = false, time = null, endTime = null, endDate = null, repeat = null) }
            "any" -> set("someday", "due", "time", "endTime") { copy(someday = false, due = false, time = null, endTime = null) }
            "due" -> set(*all) { copy(someday = false, due = true, time = null, endTime = null, endDate = null, repeat = null, fixed = false) }
            else -> set("someday", "due", "time", "endTime", "endDate") { copy(someday = false, due = false, time = time ?: "09:00", endDate = null, endTime = null).let { n -> effort?.let { n.lasting(it) } ?: n } }
        }
    }
    fun addStep() { if (step.isNotBlank()) { b = b.copy(steps = b.steps + Step(Saved.newId(), step.trim())); step = "" } }
    val ready get() = ((if (words) heard?.title else null) ?: b.title).isNotBlank()
    fun done(plan: Boolean) = ui.run {
        val x = this@Form.now.copy(title = (if (words) heard?.title else null) ?: b.title).let { if (step.isBlank()) it else it.copy(steps = it.steps + Step(Saved.newId(), step.trim())) }
        if (x.title.isBlank()) return@run
        val id = Saved.newId()
        if (old == null) store.act { addTask(id, x, today) } else store.act { updateTask(old.id, x, id) }
        close("task")
        // Show where it went, unless it never moved: a series is kept at its first day, and changing one turn of it must not throw the calendar back to there.
        if (!x.someday && (old == null || old.date != x.date && x.repeat == null)) { if (here.name == "day" && here.param != x.date) { /* the day page keeps its day */ } else chose(x.date) }
        if (plan) findTime(old?.id ?: id) else if (old == null && x.someday) tell("kept for some day") else if (old == null && x.date != today && !dayBeside && !(here.name == "day" && here.param == x.date) && here.name != "calendar") tell("added to ${Days.relative(x.date, today)}", "show me") { openDay(x.date) }
        if (x.remind != null) askForReminders()
    }
}

/** Opens a task from any row that stands for it: one turn of a repeating one, or a session planned for it. */
fun Ui.editTask(id: String?, date: String, time: String? = null) {
    val old = if (id == null) null else D.tasks.firstOrNull { it.id == Rules.rowId(id).first } ?: return
    val f = Form(this, old, date, time)
    show(Sheet("task", if (old != null) "change this" else "what is it?", "today", foot = { TaskFoot(f, it) }) { TaskBody(f) })
}
@Composable private fun RowScope.TaskFoot(f: Form, s: Sheet) = f.ui.run {
    val plan = kindOf(f.now) == "due" && f.now.effort != null
    val alone = f.b.only != null
    if (f.old != null) Bin(if (alone) "delete only this one" else if (f.old.repeat != null) "delete every one of these" else "delete this task") { s.leaving = true; if (alone) store.act("just this one removed") { skipOccurrence(f.old.id, f.turn!!) } else store.act("task deleted") { deleteTask(f.old.id) } }
    if (plan) Cancel(if (f.old != null) "save" else "just add it", on = f.ready) { f.done(false) } else Cancel("cancel") { s.leaving = true }
    First(if (plan) "find time for it" else if (f.old != null) "save" else "add it", Modifier.weight(1f), on = f.ready) { f.done(plan) }
}
@Composable private fun TaskBody(f: Form) = f.ui.run {
    val old = f.old
    val b = f.b
    val x = f.now
    val kind = kindOf(x)
    val alone = x.only != null
    val focus = remember { FocusRequester() }
    if (old == null) LaunchedEffect(Unit) { delay(120); focus.requestFocus() }
    /** The task as it would really be saved, which is what the hints are about. */
    val probe = Shape.settle(PlanTask(id = old?.id ?: "new", title = "x", cat = x.cat, date = x.date, time = x.time, endDate = x.endDate, endTime = x.endTime, due = x.due, repeat = if (alone) null else x.repeat, someday = x.someday))
    val length = Shape.length(probe)

    if (f.turn != null) Titled("which ones?") { Across(7) {
        Pill("every time", !alone, Modifier.weight(1f), 44) { f.b = b.copy(only = null, date = old!!.date, endDate = old.endDate, repeat = old.repeat) }
        Pill("only ${Days.word(f.turn, today)}", alone, Modifier.weight(1f), 44) { f.b = b.copy(only = f.turn, date = f.turn, endDate = null, repeat = null) }
    } }
    Down(7) {
        Field(b.title, "e.g. gym friday 5-6pm", "what is it", focus = focus, enter = { f.done(false) }) { f.b = f.b.copy(title = it) }
        val h = f.heard
        if (h != null) Across(8) { Box(Modifier.weight(1f)) { if (f.words) Flow(6) { HeardChips(h) } else Aside("kept as the name") }; Link(if (f.words) "keep my words" else "use the time in it") { f.words = !f.words } }
    }
    Titled("when?") { Down(5) { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { for ((k, name) in KINDS) Pill(name, kind == k, Modifier.weight(if (k == "due") 0.85f else 1f), 44, 13, tight = true) { f.pick(k) } }; Hint(KINDS.first { it.first == kind }.third) } }
    fun day(d: String?) { if (d != null) f.set("date", "endDate") { val n = endDate?.let { Days.between(date, it) } ?: 0; copy(date = d, endDate = if (n > 0) Days.add(d, n) else null) } }
    when (kind) {
        "time" -> {
            Titled("starts") { Across(8) {
                DateField(x.date, "start date", Modifier.weight(1f)) { day(it) }
                TimeField(x.time, "start time", Modifier.weight(1f)) { t -> f.set("time", "endTime", "endDate") { if (length != null && t != null) copy(time = t).lasting(length) else copy(time = t ?: "09:00") } }
            } }
            Titled("ends") { Across(8) {
                DateField(probe.endDate ?: x.date, "end date", Modifier.weight(1f), min = x.date) { d -> f.set("endDate", "endTime") { copy(endDate = d?.takeIf { it > date }, endTime = endTime ?: "17:00") } }
                TimeField(x.endTime, "end time", Modifier.weight(1f), blank = true, empty = "no end") { t -> f.set("endTime", "endDate") { copy(endTime = t, endDate = endDate?.takeIf { t != null && it > Days.add(date, 1) }) } }
            } }
            Down(5) {
                Flow(7) { for (m in LENGTHS) Pill(Days.howLong(m), length == m, bg = Green.soft, ink = Green.ink) { f.set("time", "endTime", "endDate") { lasting(m) } }; Pill("no end", x.endTime == null, bg = Green.soft, ink = Green.ink) { f.set("endTime", "endDate") { copy(endTime = null, endDate = null) } } }
                if (length != null && length !in LENGTHS) Hint(if (length >= 1440) Say.whenIs(probe) else "that is ${Days.howLong(length)}")
            }
            val clash = if (f.ready) Plan.overlapping(D.tasks, probe) else emptyList()
            if (clash.isNotEmpty()) Down(8, Modifier.fillMaxWidth().sticker(Gold.soft, 15).padding(12.dp, 9.dp, 12.dp, 10.dp)) {
                T("at the same time as ${clash[0].title} (${Say.whenIs(clash[0])})${if (clash.size > 1) " and ${clash.size - 1} more" else ""}", F.Text, 14, Gold.ink, wrap = true, tall = 1.35f)
                Plan.nextFree(D.tasks.filter { it.id != old?.id }, length ?: 30, S, now, probe.date)?.let { (d, t) -> ChipBtn("free ${Days.word(d, today)} at ${if (length != null) Days.timeRange(t, Shape.toClock(Shape.toMin(t) + length)) else Days.clock(t)}", C.paper, Gold.ink) { f.set("date", "time", "endTime", "endDate") { copy(date = d, time = t).let { if (length != null) it.lasting(length) else it } } } }
            }
            Across(12) { Down(0, Modifier.weight(1f)) { T("it happens by itself", F.Strong, 14.5, C.word); Hint("a class or a meeting. nothing to tick off") }; Switch(x.fixed, "it happens by itself") { v -> f.set("fixed") { copy(fixed = v) } } }
        }
        "any" -> {
            Titled("day") { Across(8) { DateField(x.date, "day", Modifier.weight(1f)) { day(it) }; DateField(x.endDate, "last day, if it takes more than one", Modifier.weight(1f), min = x.date, blank = true, empty = "until") { d -> f.set("endDate") { copy(endDate = d?.takeIf { it > date }) } } } }
            Effort(f, "how long might it take?", EFFORTS, false)
        }
        "due" -> {
            Titled("finished by") { Across(8) { DateField(x.date, "due date", Modifier.weight(1f)) { day(it) }; TimeField(x.time, "due time", Modifier.weight(1f), blank = true) { t -> f.set("time") { copy(time = t) } } } }
            Effort(f, "how long will it take, all together?", WORKS, true)
            Hint(if (x.effort != null) "it can look for free time before then. you see the plan first." else "a rough guess is enough. with one, it can find time for it.")
        }
    }
    Titled("how urgent is it?") { Across(7) {
        for ((k, part) in listOf("mild" to 1f, "important" to 1.45f, "vimp" to 1.95f)) {
            val c = catOf(k); val on = catOf(x.cat) == c
            Row(Modifier.weight(part).tap(c.name, chosen = on, radius = 16) { f.set("cat") { copy(cat = k) } }.heightIn(46.dp).sticker(if (on) c.solid else c.soft, 16, 2, if (on) lift else null), Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { Dot(12, if (on) C.onRed else c.color, line = 2); T(c.name, F.Strong, 13, if (on) c.onSolid else c.ink, snug = true) }
        }
    } }
    Column(Modifier.fillMaxWidth().sticker(C.paper, 18)) {
        Fold(f, "steps", "checklist", "small steps", if (b.steps.isNotEmpty()) many(b.steps.size, "step") else "makes starting easier") {
            Down(6) {
                for ((i, p) in b.steps.withIndex()) key(p.id) { Across(8) { T("${i + 1}", F.Show, 15, C.said, Modifier.width(20.dp), align = TextAlign.Center); Field(p.text, "", "step ${i + 1}", Modifier.weight(1f), 42, F.Text, 15, 13) { t -> f.b = f.b.copy(steps = f.b.steps.map { if (it.id == p.id) it.copy(text = t) else it }) }; Quiet("trash", "remove step ${i + 1}") { f.b = b.copy(steps = b.steps.filter { it.id != p.id }) } } }
                Across(8) { T("${b.steps.size + 1}", F.Show, 15, C.said, Modifier.width(20.dp), align = TextAlign.Center); Field(f.step, if (b.steps.isNotEmpty()) "and then?" else "the first tiny thing", "a new step", Modifier.weight(1f), 42, F.Text, 15, 13, enter = f::addStep) { f.step = it }; IconBtn("plus", "add this step", drawn = 16, bg = Green.soft, ink = Green.ink, radius = 13, on = f.step.isNotBlank(), act = f::addStep) }
            }
        }
        val each = x.repeat
        if ((kind == "time" || kind == "any") && !alone) { Rule(); Fold(f, "repeat", "refresh", "repeat", if (each == null) "only once" else Say.repeats(each, x.date)) {
            Down(11) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { for ((e, label) in REPEATS) Pill(label, each?.every == e, Modifier.weight(1f), 44, 13, "repeats $label", true) { f.set("repeat") { copy(repeat = e?.let { Repeat(it, repeat?.until) }) } } }
                if (each != null) {
                    if (each.every == "week") {
                        val on = Shape.weekdays(x.date, each)
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) { for (i in 0..6) { val d = (i + S.weekStart) % 7; val me = d in on; Pill(Days.SHORT[d].take(2), me, Modifier.weight(1f), 42, 14, Days.LONG[d], true, Green.solid, Green.onSolid) {
                            // The last one cannot be taken off: a repeat on no day is not a repeat.
                            val next = if (me) on - d else (on + d).sorted(); if (next.isNotEmpty()) f.set("repeat") { copy(repeat = each.copy(days = next)) } } } }
                    }
                    Titled("until") { DateField(each.until, "repeat until", min = x.date, blank = true, empty = "keeps going") { d -> f.set("repeat") { copy(repeat = each.copy(until = d)) } } }
                    val dom = Days.of(x.date).dayOfMonth
                    if (each.every == "month" && dom > 28) Hint("months without a $dom${if (dom == 31) "st" else "th"} are skipped")
                }
            }
        } }
        if (kind != "someday") { Rule(); Fold(f, "remind", "bell", "reminder", REMINDS.firstOrNull { it.first == x.remind }?.second ?: "set") { Flow(7) { for ((m, label) in REMINDS) Pill(label, x.remind == m, name = "remind me: $label", bg = Green.soft, ink = Green.ink) { f.set("remind") { copy(remind = m) } } } } }
        Rule()
        Fold(f, "note", "note", "note", b.note.trim().lineSequence().first().ifEmpty { "anything to remember?" }) { Field(b.note, "room 302 · bring the calculator", "notes for this task", Modifier.fillMaxWidth(), 92, F.Text, 15, 15, many = true) { f.b = f.b.copy(note = it) } }
    }
    if (old != null && old.sessions.isNotEmpty()) Hint(many(old.sessions.count { !it.done }, "planned session") + if ((old.worked ?: 0) > 0) " · ${Days.howLong(old.worked!!)} worked" else "")
    if (f.turn != null && !alone) Hint("this changes every one of them, since ${Days.prettyFull(old!!.date)}")
}
@Composable private fun Rule() = Box(Modifier.fillMaxWidth().height(2.dp).background(C.hair))
@Composable private fun Fold(f: Form, key: String, icon: String, name: String, says: String, body: @Composable () -> Unit) {
    val on = key in f.folds
    // What was just opened may lie under the buttons at the foot: it comes into sight by itself.
    val see = remember { BringIntoViewRequester() }
    var pressed by remember { mutableStateOf(false) }
    LaunchedEffect(on) { if (on && pressed) { delay(60); see.bringIntoView() } }
    Column(Modifier.bringIntoViewRequester(see)) {
        Across(10, Modifier.tap("$name: $says", quiet = true, says = if (on) "open" else "closed") { pressed = true; f.folds = if (on) f.folds - key else f.folds + key }.fillMaxWidth().heightIn(50.dp).padding(horizontal = 13.dp)) { Sign(icon, 17, C.said); T(name, F.Strong, 15, C.word); Aside(says, m = Modifier.weight(1f), align = TextAlign.End); Sign(if (on) "chevronUp" else "chevronDown", 14, C.said, weight = 3f) }
        if (on) Box(Modifier.padding(12.dp, 2.dp, 12.dp, 13.dp)) { body() }
    }
}
@Composable private fun Ui.Effort(f: Form, label: String, usual: List<Int>, own: Boolean) = Down(8) {
    val e = f.now.effort
    val all = if (e != null && !own && e !in usual) (usual.dropLast(1) + e).sorted() else usual
    Titled(label) { Flow(7) {
        for (m in all) Pill(Days.howLong(m), e == m, bg = Green.soft, ink = Green.ink) { f.own = ""; f.set("effort") { copy(effort = if (e == m) null else m) } }
        if (own) Across(7) { Field(f.own, "or", "hours it will take", Modifier.width(70.dp), 42, F.Text, 15, 13, kind = Digits) { v -> f.own = v; val m = number(v); f.set("effort") { copy(effort = if (m > 0) round(m.coerceIn(0.25, 200.0) * 60).toInt() else null) } }; Aside("hours") }
    } }
    val factor = Plan.guessFactor(D.tasks)
    if (factor != null && factor >= 1.2 && e != null) {
        val longer = (round(e * factor / 5) * 5).toInt()
        if (longer > e) Box(Modifier.tap("make it ${Days.howLong(longer)}", radius = 15) { f.own = if (own) Rules.num(longer / 60.0) else ""; f.set("effort") { copy(effort = longer) } }.fillMaxWidth().dashed(15, line = 2.5f).padding(12.dp, 9.dp)) { Aside("things usually take you ${Rules.num(factor)} times your guess. make it ${Days.howLong(longer)}?", color = C.title, wrap = true) }
    }
}
