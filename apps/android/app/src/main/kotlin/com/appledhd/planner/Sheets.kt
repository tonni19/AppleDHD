package com.appledhd.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import kotlinx.coroutines.delay

// The smaller forms, search, planning the work before a deadline and closing the day.

/** The field a form begins with has the cursor when it opens. */
@Composable fun first(): FocusRequester { val f = remember { FocusRequester() }; LaunchedEffect(Unit) { delay(120); f.requestFocus() }; return f }
/** What the numbers above it come to. */
@Composable private fun Sums(t: Tone, small: String, big: String) = Across(11, Modifier.fillMaxWidth().sticker(t.bg, 20).padding(14.dp, 9.dp, 14.dp, 11.dp)) { Sign("check", 17, t.ink, weight = 3f); Down(0) { Aside(small, 16, t.ink); T(big, F.Strong, 15, t.ink, wrap = true) } }
@Composable private fun RowScope.Save(text: String, c: Cat, on: Boolean = true, act: () -> Unit) = Big(text, c.color, c.onSolid, Modifier.weight(1f), on = on, act = act)

fun Ui.editGoal(id: String?) {
    val g = D.goals.firstOrNull { it.id == id }
    var name by mutableStateOf(g?.name ?: "")
    var hours by mutableStateOf(Rules.num(g?.perDay ?: 2.0))
    var days by mutableStateOf("${g?.targetD ?: 10}")
    fun per() = number(hours).let { if (it > 0) it.coerceIn(0.25, 24.0) else 1.0 }
    fun over() = round(number(days)).coerceIn(1.0, 3650.0).toInt()
    fun done() { if (name.isBlank()) return; close("goal"); if (g == null) store.act { addGoal(Saved.newId(), name, per(), over().toDouble(), today) } else store.act { updateGoal(g.id, name, per(), over().toDouble()) } }
    show(Sheet("goal", if (g == null) "what do you want to work on?" else "edit this goal", "goals", foot = { s ->
        if (g != null) Bin("delete this goal") { s.leaving = true; store.act("goal deleted") { deleteGoal(g.id) } }
        Cancel("cancel") { s.leaving = true }; Save(if (g == null) "start it" else "save", Green, name.isNotBlank(), ::done)
    }) {
        val f = if (g == null) first() else null
        Field(name, "e.g. animation practice", "goal name", focus = f, enter = ::done) { name = it }
        Across(10) { Titled("hours a day", Modifier.weight(1f)) { Field(hours, "2", "hours a day", tall = 50, kind = Digits, enter = ::done) { hours = it } }; Titled("over days", Modifier.weight(1f)) { Field(days, "10", "over days", tall = 50, kind = Digits, enter = ::done) { days = it } } }
        Sums(GoalTone, "that adds up to", "${Rules.hrs(round(per() * over() * 10) / 10)} · finish by ${Days.pretty(Days.add(if (g == null || g.startDate == "") today else g.startDate, over() - 1))}")
    })
}
fun Ui.setHours(g: Goal) {
    var text by mutableStateOf(Rules.num(g.log[today] ?: g.perDay))
    fun done(h: Double) { close("hours"); store.act { setGoalHours(g.id, today, h) } }
    show(Sheet("hours", "hours on ${g.name}", "goals", foot = { Cancel("clear") { done(0.0) }; Save("save", Green) { done(number(text)) } }) {
        Titled("how many hours today?") { Field(text, "0", "hours today", kind = Digits, enter = { done(number(text)) }) { text = it } }
        Flow(7) { for (h in listOf(0.5, 1.0, 1.5, 2.0, 3.0, 4.0)) ChipBtn(Rules.hrs(h), C.paper, Green.ink) { text = Rules.num(h) } }
    })
}
@Composable fun Scope(text: String, on: Boolean, m: Modifier, act: () -> Unit) = Big(text, if (on) Plum.color else C.paper, if (on) Plum.onSolid else Plum.ink, m, 46, 14, radius = 15, chosen = on, snug = true, act = act)
fun Ui.editBudget() {
    var scope by mutableStateOf(D.budget.scope)
    var amount by mutableStateOf(if (D.budget.amount > 0) Rules.num(D.budget.amount) else "")
    var saving by mutableStateOf(if (D.budget.saving > 0) Rules.num(D.budget.saving) else "")
    fun m(n: Double) = Rules.money(n, S.currency)
    fun done() { close("budget"); budgetView = scope; store.act { setBudget(scope, number(amount), number(saving)) } }
    show(Sheet("budget", "how do you budget?", "budget", Plum.ink, foot = { s -> Cancel("cancel") { s.leaving = true }; Save("save it", Plum, act = ::done) }) {
        val f = first()
        Titled("i plan by") { Across(8) { for (k in listOf("day", "week", "month")) Scope(k, scope == k, Modifier.weight(1f)) { scope = k } } }
        Across(10) { Titled("amount a $scope", Modifier.weight(1f)) { Field(amount, "0", "amount", tall = 50, kind = Digits, focus = f, enter = ::done) { amount = it } }; Titled("saving goal", Modifier.weight(1f)) { Field(saving, "0", "saving goal", tall = 50, kind = Digits, enter = ::done) { saving = it } } }
        val a = number(amount); val month = Days.inMonth(today); val per = if (scope == "day") a else if (scope == "week") a / 7 else a / month
        Sums(BudgetTone, "that works out to", "${m(per)} a day · ${m(per * 7)} a week · ${m(per * month)} this month")
    })
}
fun Ui.nameNote(n: Note?) {
    var name by mutableStateOf(n?.title ?: "")
    var kind by mutableStateOf("page")
    fun done() {
        if (name.isBlank()) return
        close("name")
        if (n != null) { store.act { renameList(n.id, name) }; return }
        val id = Saved.newId()
        store.act { addList(id, name, kind, lists.size % 6) }
        openNote(id)
    }
    show(Sheet("name", if (n == null) "name the note" else "rename this note", "notes", foot = { s -> Cancel("cancel") { s.leaving = true }; Save(if (n == null) "make it" else "save", Gold, name.isNotBlank(), ::done) }) {
        Field(name, "e.g. monthly rent · resolutions", "note name", focus = first(), enter = ::done) { name = it }
        if (n == null) Titled("what kind?") { Across(9) { for ((k, icon, says) in listOf(Triple("page", "note", "write and tick"), Triple("board", "board", "sticky notes"))) {
            val on = kind == k; val ink = if (on) Gold.ink else C.said
            Across(10, Modifier.weight(1f).tap(k, chosen = on, radius = 16) { kind = k }.sticker(if (on) Gold.soft else C.paper, 16, 2, if (on) lift else null).padding(12.dp, 7.dp, 12.dp, 8.dp)) { Sign(icon, 18, ink, weight = 2.6f); Down(0) { T(k, F.Show, 14.5, ink); Aside(says, 14.5, ink) } }
        } } }
    })
}
fun range(from: String, to: String?) = if (to == null) "${Days.prettyFull(from)} → ongoing" else "${if (from.take(4) == to.take(4)) Days.pretty(from) else Days.prettyFull(from)} → ${Days.prettyFull(to)}"
fun Ui.editPeriod(p: Period?) {
    var start by mutableStateOf(p?.start ?: today)
    var end by mutableStateOf(p?.end)
    fun wrong(): String? { val e = end; return if (start > today) "the start is still to come" else if (e != null && e < start) "the end is before the start" else if (e != null && e > today) "the end is still to come. leave it open for now" else null }
    show(Sheet("period", if (p == null) "log a period" else "edit this period", "cycle", Rose.ink, foot = { s ->
        if (p != null) Bin("delete this period") { s.leaving = true; store.act("period deleted") { deletePeriod(p.id) } }
        Cancel("cancel") { s.leaving = true }; Save("save", Rose, wrong() == null) { s.leaving = true; store.act { logPeriod(p?.id ?: Saved.newId(), start, end, today) } }
    }) {
        Across(10) { Titled("started", Modifier.weight(1f)) { DateField(start, "start date", max = today) { if (it != null) start = it } }; Titled("ended", Modifier.weight(1f)) { DateField(end, "end date", min = start, max = today, blank = true, empty = "still going") { end = it } } }
        val e = end
        Hint(wrong() ?: if (e != null && Days.between(start, e) > 20) "that is over three weeks. are the dates right?" else if (e == null) "leave the end open if it is still going" else range(start, e), Rose.ink)
    })
}

// ------------------------------------------------------------ search
private class Hit(val slot: String, val kind: String, val title: String, val sub: String, val bg: Color, val ink: Color, val open: () -> Unit)
private fun Ui.unsearch() { close("search"); if (here.name == "search") stack = stack.dropLast(1).ifEmpty { listOf(Place("home")) } }
private fun Ui.hits(typed: String): List<Hit> {
    val q = typed.trim()
    if (q == "") return emptyList()
    fun has(s: String?) = s != null && s.contains(q, true)
    val l = mutableListOf<Hit>()
    for (t in D.tasks.filter { t -> has(t.title) || has(t.note) || t.steps.any { has(it.text) } }.sortedByDescending { it.date }.take(20)) {
        val c = catOf(t.cat)
        val on = if (t.repeat == null) t.date else Rules.next(t, Days.at(today, "00:00") - 1, 1, 400).firstOrNull()?.date ?: t.date       // a repeating task is found at its next turn, not at the day it began
        l += Hit("today", if (t.done) "done" else "task", t.title, if (t.someday) "some day" else t.repeat?.let { "${Say.repeats(it, t.date)} · next ${Days.relative(on, today)}" } ?: "${if (t.due) "due " else ""}${Days.word(t.date, today)} · ${Days.prettyFull(t.date)}", c.soft, c.ink) { editTask(t.id, on) }
    }
    if (S.shows("notes")) for (n in D.lists.filter { n -> has(n.title) || has(n.text) || n.stickies.any { has(it.text) } }.take(12)) l += Hit("notes", if (n.kind == "board") "board" else "note", n.title, (n.text.split('\n') + n.stickies.map { it.text }).firstOrNull(::has)?.trim() ?: "matches the title", Gold.soft, Gold.ink) { unsearch(); go("note", n.id) }
    if (S.shows("goals")) for (g in D.goals.filter { has(it.name) }.take(8)) l += Hit("goals", "goal", g.name, "${Rules.hrs(g.perDay)} a day for ${many(g.targetD, "day")}", Green.soft, Green.ink) { unsearch(); go("goals") }
    if (S.shows("budget")) {
        for (n in D.budgetNotes.filter { has(it.text) }.take(8)) l += Hit("budget", "budget note", n.text, Days.relative(n.date, today), Plum.soft, Plum.ink) { unsearch(); openDay(n.date) }
        for (x in D.spends.filter { has(it.label) }.asReversed().take(8)) l += Hit("budget", "spent", "${x.label} · ${Rules.money(x.amount, S.currency)}", Days.relative(x.date, today), Plum.soft, Plum.ink) { unsearch(); openDay(x.date) }
    }
    return l
}
/** The field, and under it what it finds. */
@Composable private fun Ui.Finder() = Down(14) {
    var term by remember { mutableStateOf("") }
    val all = remember(term, D) { hits(term) }
    Field(term, "search tasks, notes, goals, spending", "search", tall = 52, lead = "search", focus = first(), enter = { all.firstOrNull()?.open?.invoke() }) { term = it }
    if (term.isBlank()) Empty("search everything", "tasks, notes, stickies, goals and spending, all at once.", { Art("search", 92, dx = 2, dy = 3) })
    else if (all.isEmpty()) Empty("nothing found", "no match for “${term.trim()}”")
    else Down(8) { Aside(many(all.size, "result"), 16); for (h in all) Lay(Modifier.tap(null, radius = 18, act = h.open)) { Across(11) { Art(h.slot, 30, dy = 1); Down(0, Modifier.weight(1f)) { T(h.title, F.Strong, 15, C.word); Aside(h.sub, 14.5) }; Chip(h.kind, h.bg, h.ink) } } }
}
fun Ui.openSearch() = show(Sheet("search", "search", "search", width = 620, high = true, gone = { if (here.name == "search") pop() }) { Finder() })
@Composable fun Ui.SearchPage() = Screen("search", C.card, { Header("search", null, Plain, back, "search") }) { Finder() }

// ------------------------------------------------------------ finding time
private val TIMES = listOf(null to "whenever", "morning" to "mornings", "afternoon" to "afternoons", "evening" to "evenings")
/** A suggestion for when to do the work before a deadline. Nothing is on the calendar until it is accepted, any piece can be taken out, and when it does not all fit the form says so and offers ways to make it. */
fun Ui.findTime(id: String) {
    if (D.tasks.none { it.id == id }) return
    var best by mutableStateOf(S.bestTime)
    var limit by mutableIntStateOf(S.dailyLimit)
    var rest by mutableStateOf(S.restDays)
    var out by mutableStateOf(emptySet<String>())
    val at = Days.now()                                                     // the minute it opened: a plan that shifts while it is being read cannot be agreed to
    fun by(most: Int = limit, off: List<Int> = rest) = S.copy(bestTime = best, dailyLimit = most, restDays = off)
    fun slots(task: PlanTask) = Plan.work(D.tasks, task, by(), at).slots.filter { "${it.date} ${it.time}" !in out }
    fun again(run: () -> Unit) { out = emptySet(); run() }
    show(Sheet("plan", "time for ${D.tasks.first { it.id == id }.title}", "calendar", foot = { s ->
        val l = D.tasks.firstOrNull { it.id == id }?.let(::slots).orEmpty()
        Cancel("not now") { s.leaving = true }
        First("use this plan", Modifier.weight(1f), on = l.isNotEmpty()) { s.leaving = true; store.act("${many(l.size, "time")} on your calendar") { planTask(id, l.map { Session(Saved.newId(), it.date, it.time, it.minutes) }) } }
    }) {
        val task = D.tasks.firstOrNull { it.id == id } ?: return@Sheet
        val plan = Plan.work(D.tasks, task, by(), at)
        val slots = slots(task)
        val others = D.tasks.filter { it.id != id }
        val due = Say.whenIs(task)
        Hint("${Days.howLong(Plan.workLeft(task))} of work, ${if (due == "due this day") "due" else due} ${Days.word(task.date, today)}. ${if (slots.isNotEmpty()) "here is one way to do it. nothing is on your calendar yet." else ""}")
        Titled("best time for you?") { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { for ((k, name) in TIMES) Pill(name, best == k, Modifier.weight(if (k == "afternoon") 1.2f else 1f), size = 12.5, tight = true, bg = Green.soft, ink = Green.ink) { again { best = k } } } }
        if (slots.isEmpty()) Hint("there is no free time left before then.")
        else Down(7) { for (x in slots) key(x.date, x.time) { Across(10, Modifier.fillMaxWidth().dashed(16, C.edge, 1f, 2f, C.paper).padding(13.dp, 5.dp, 5.dp, 5.dp)) { Down(0, Modifier.weight(1f)) { T(Days.word(x.date, today), F.Strong, 15, C.word); T("${Days.timeRange(x.time, Shape.toClock(Shape.toMin(x.time) + x.minutes))} · ${Days.howLong(x.minutes)}", F.Text, 13.5, C.said) }; Quiet("close", "leave out ${Days.word(x.date, today)}", drawn = 15) { out = out + "${x.date} ${x.time}" } } } }
        if (plan.short > 0) Down(9, Modifier.fillMaxWidth().sticker(Gold.soft, 16).padding(13.dp, 10.dp, 13.dp, 11.dp)) {
            fun helps(how: Settings) = Plan.work(D.tasks, task, how, at).short < plan.short
            T("${Days.howLong(plan.short)} does not fit yet. some ways to make it fit:", F.Strong, 14.5, Gold.ink, wrap = true, tall = 1.35f)
            Flow(7) {
                if (helps(by(limit + 60))) ChipBtn("up to ${Days.howLong(limit + 60)} a day", C.paper, Gold.ink) { again { limit += 60 } }
                if (rest.isNotEmpty() && helps(by(off = emptyList()))) ChipBtn("use rest days too", C.paper, Gold.ink) { again { rest = emptyList() } }
                ChipBtn("give it two more days", C.paper, Gold.ink) { again { store.act { moveTaskToDay(id, task.date, Days.add(task.date, 2), Saved.newId()) } } }
            }
        }
        val days = (0 until 60).map { Days.add(today, it) }.filter { it <= task.date }.take(14)
        if (slots.isNotEmpty() && days.size > 1) Down(3) {
            fun mine(d: String) = slots.filter { it.date == d }.sumOf { it.minutes }
            val top = maxOf(limit, days.maxOf { Plan.plannedOn(others, it) + mine(it) })
            val tall = 62f
            Box {
                Row(Modifier.fillMaxWidth().height(tall.dp), Arrangement.spacedBy(4.dp), Alignment.Bottom) { for (d in days) {
                    val had = Plan.plannedOn(others, d); val more = mine(d)
                    Column(Modifier.weight(1f)) {
                        if (more > 0) Box(Modifier.fillMaxWidth().height((more * tall / top).dp).sticker(C.red, 6, 2, ink = C.ink))
                        if (had > 0) Box(Modifier.fillMaxWidth().height((had * tall / top).dp).sticker(C.sunk, 6, 2, ink = C.ink))
                        if (had + more == 0) Box(Modifier.fillMaxWidth().height(4.dp).background(C.ink.copy(alpha = 0.18f), RoundedCornerShape(2.dp)))
                    }
                } }
                Dotted(m = Modifier.align(Alignment.BottomStart).padding(bottom = (limit * tall / top).dp))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { for (d in days) Aside(Days.SHORT[Days.dow(d)].take(if (days.size > 7) 2 else 3), 13.5, if (Days.dow(d) in rest) C.faint else C.said, Modifier.weight(1f), align = androidx.compose.ui.text.style.TextAlign.Center) }
            Hint("why these? they are free, and no day goes past ${Days.howLong(limit)} of planned work${if (rest.isNotEmpty()) ". rest days are left alone" else ""}.")
        }
    })
}

// ------------------------------------------------------------ closing the day
/** It begins with what did happen, because that is what a list of leftovers hides, and then gives each leftover somewhere to go, so tomorrow does not start with a pile. */
fun Ui.closeDay() = show(Sheet("wrap", "how did today go?", "today", foot = { s -> First(if (Rules.on(D.tasks, today).any(Rules::open)) "that will do for today" else "good night", Modifier.weight(1f)) { s.leaving = true; store.set { copy(wrapped = today) } } }) {
    val l = Rules.on(D.tasks, today)
    val done = l.filter { it.done }
    val left = l.filter(Rules::open)
    val single = left.filter { it.repeat == null }
    val spent = done.sumOf { it.worked ?: 0 }
    Down(1, Modifier.fillMaxWidth().sticker(Green.soft, 18).padding(14.dp, 11.dp, 14.dp, 12.dp)) { T(if (done.isEmpty()) "some days are for getting through" else "you did ${many(done.size, "thing")}${if (spent >= 5) ", with ${Days.howLong(spent)} on the timer" else ""}", F.Show, 17, Green.ink, wrap = true); Aside(if (done.isEmpty()) "tomorrow is a new page." else done.take(6).joinToString(" · ") { it.title }, 16, Green.ink, wrap = true) }
    if (left.isNotEmpty()) Down(8) {
        Across(10, Modifier.heightIn(42.dp)) { T("still open", F.Show, 17, m = Modifier.weight(1f), head = true); if (single.size > 1) ChipBtn("all to tomorrow", C.pale, C.said) { store.act("${single.size} moved to tomorrow") { single.fold(this) { a, t -> a.halted(t.id).moveTaskToDay(t.id, t.date, Days.add(today, 1), Saved.newId()) } } } }
        for (t in left) key(t.id) { Lay(radius = 17, pad = PaddingValues(12.dp, 9.dp, 12.dp, 11.dp)) { Down(8) { Down(0) { T(t.title, F.Strong, 15, C.word, wrap = true); T(Say.whenIs(t, today), F.Text, 12.5, C.said) }; Flow(6) {
            ChipBtn("i did it", C.paper, Green.ink, icon = "check") { toggle(t) }
            if (t.repeat != null) ChipBtn("skip today", C.paper, C.title) { putOff(t, "someday") } else { ChipBtn("tomorrow", C.paper, C.title) { putOff(t, "tomorrow") }; if (t.session == null) ChipBtn("some day", C.paper, C.title) { putOff(t, "someday") } }
        } } } }
    }
    Plan.blocks(D.tasks, Days.add(today, 1)).firstOrNull { !it.tail && !it.task.done }?.let { Hint("tomorrow starts with ${it.task.title}, ${Say.whenIs(it.task)}.") }
})
