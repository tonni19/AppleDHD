package com.appledhd.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import kotlin.math.abs

// Goals, cycle and budget: each section's own page.

@Composable fun Ui.GoalsPage() = Screen("goals", wash(GoalTone), { Header("extra goals", "hours you want to put in", GoalTone, back, "goals") }) {
    val (off, on) = D.goals.partition { it.archived }
    Down(14) {
        if (D.goals.isEmpty()) Empty("no goals yet", "set something you want to chip away at: so many hours a day, over so many days.", { Art("goals", 44) })
        if (on.isNotEmpty()) Tiles(on, 320, 14, { it.id }) { _, g -> GoalCard(g) }
        Footer("new goal", "plus", Green.ink) { editGoal(null) }
        if (off.isNotEmpty()) {
            T("finished", F.Show, 17, C.said, Modifier.padding(top = 8.dp), head = true)
            Tiles(off, 320, 10, { it.id }) { _, g -> Lay(bg = C.sunk, lifted = false) { Across(10) { T(g.name, F.Strong, 14.5, C.said, Modifier.weight(1f), struck = true); IconBtn("refresh", "restore ${g.name}", bg = Green.soft, ink = Green.ink) { store.act { archiveGoal(g.id, false) } }; Bin("delete ${g.name}") { store.act("goal deleted") { deleteGoal(g.id) } } } } }
        }
    }
}
@Composable private fun Ui.GoalCard(g: Goal) = Lay(radius = 24, pad = PaddingValues(14.dp)) {
    val s = Rules.stats(g, today)
    val timer = D.timer?.takeIf { it.goalId == g.id }
    val behind = !s.complete && s.hoursDone < s.expectedByNow - 0.01
    val tone = if (behind) Gold else Green
    Column {
        Across(10, up = Alignment.Top) { Art("goals", 34); Down(0, Modifier.weight(1f).tap("edit ${g.name}", quiet = true, radius = 12) { editGoal(g.id) }) { T(g.name, F.Show, 18, C.word, wrap = true, tall = 1.2f, head = true); Aside("${Rules.hrs(g.perDay)} a day for ${many(g.targetD, "day")}") } }
        Bar(s.pct, if (behind) Gold.color else Green.color, 16, Modifier.padding(top = 9.dp))
        Across(8, Modifier.padding(top = 6.dp, bottom = 10.dp)) { T("${Rules.num(s.hoursDone)} of ${Rules.hrs(s.targetHours)}", F.Strong, 13.5, Green.ink, Modifier.weight(1f)); Aside("finish by ${Days.pretty(s.finishBy)}") }
        // Behind is only a number that hurts. What it takes from here is one that helps.
        Chip(if (s.complete) "target reached" else if (!behind) "on track" else s.paceFromHere?.let { "${Rules.hrs(it)} a day from here" } ?: "keep going", tone.soft, tone.ink, icon = if (s.complete) "check" else null)
        Row(Modifier.padding(top = 13.dp).tap(if (timer == null) "start working on ${g.name}" else "stop working on ${g.name} and log it", radius = 17) { if (timer == null) store.act { startTimer(g.id, Days.now()) } else stopTimer() }.fillMaxWidth().heightIn(48.dp).sticker(if (timer == null) Green.color else C.glow, 17, 2, lift, pressed(if (timer == null) Green.color else Gold.color).second), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
            Sign("clock", 17, if (timer == null) Green.onSolid else Gold.onSolid, weight = 2.8f)
            if (timer == null) T("start working on it", F.Show, 16, Green.onSolid) else { Elapsed(timer, F.Show, 16, Gold.onSolid); T("· stop and log it", F.Soft, 16, Gold.onSolid) }
        }
        Across(4, Modifier.padding(top = 9.dp, bottom = 12.dp).fillMaxWidth().background(if (s.todayHours > 0) Green.soft else C.sunk, RoundedCornerShape(17.dp)).padding(3.dp)) {
            Quiet("minus", "half an hour less on ${g.name}", Modifier.width(48.dp), ink = Green.ink, on = s.todayHours > 0) { store.act { addGoalHours(g.id, today, -0.5) } }
            Box(Modifier.weight(1f).tap("set the exact hours for ${g.name} today", quiet = true, radius = 14) { setHours(g) }.heightIn(42.dp), Alignment.Center) { T(if (s.todayHours > 0) "${Rules.hrs(s.todayHours)} today" else "nothing yet today", F.Strong, 15, if (s.todayHours > 0) Green.ink else C.said) }
            Quiet("plus", "half an hour more on ${g.name}", Modifier.width(48.dp), ink = Green.ink) { store.act { addGoalHours(g.id, today, 0.5) } }
        }
        Seven(7, 5) { i ->
            val d = Days.add(today, i - 6)
            val h = g.log[d] ?: 0.0
            val part = if (g.perDay > 0) minOf(1.0, h / g.perDay).toFloat() else 0f
            Down(2, Modifier.fillMaxWidth().semantics(true) { contentDescription = "${Days.pretty(d)}: ${Rules.hrs(h)}" }, Alignment.CenterHorizontally) { Box(Modifier.fillMaxWidth().height(26.dp).background(if (h > 0) Green.color.copy(alpha = 0.35f + part * 0.65f) else C.sunk, RoundedCornerShape(8.dp)), Alignment.Center) { if (h > 0) T(Rules.num(h), F.Strong, 11, Green.onSolid) }; Aside(if (d == today) "today" else "${Days.of(d).dayOfMonth}", 13.5, if (d == today) C.redInk else C.said) }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) { Link("mark finished", "check", Modifier.offset(x = (-8).dp)) { store.act("goal finished") { archiveGoal(g.id, true) } }; Bin("delete ${g.name}") { store.act("goal deleted") { deleteGoal(g.id) } } }
    }
}

// ------------------------------------------------------------ cycle
@Composable fun Ui.CyclePage() {
    val c = Rules.cycle(D.periods, S.cycleLength, today)
    val until = c.daysUntilNext
    val ink = Rose.ink
    fun length(n: Int?) = store.set { copy(cycleLength = n) }
    val left: @Composable () -> Unit = { Down(14) {
        Lay(bg = Rose.soft, radius = 22, pad = PaddingValues(15.dp, 12.dp, 15.dp, 14.dp)) {
            if (c.lastStart == null) Aside("log your first period and AppleDHD will predict the next one. after two or more it averages your own cycle instead of guessing.", 17, ink, wrap = true)
            else Down(0) {
                Aside(if (c.ongoing != null) "period ongoing" else if ((until ?: 0) < 0) "was expected" else if ((until ?: 0) <= 1) "next expected" else "next expected in $until days", 17, ink)
                T(if (c.ongoing != null) "day ${maxOf(1, Days.between(c.ongoing!!.start, today) + 1)}" else if ((until ?: 0) < -1) "${-until!!} days ago" else Days.relative(c.nextStart!!, today), F.Show, 30, ink, tall = 1.2f)
                Flow(6, Modifier.padding(top = 8.dp)) { Chip("${c.length} day cycle", C.paper, ink); Chip("~${c.duration} day period", C.paper, ink) }
                if (c.ongoing != null) ChipBtn("mark it ended today", Rose.color, Rose.onSolid, Modifier.padding(top = 11.dp), 44, 14, "check") { store.act("period ended") { endPeriod(today) } }
            }
        }
        Footer("log a period", "plus", ink) { editPeriod(null) }
        val coming = c.nextStart?.let { n -> (1..3).map { Days.add(n, c.length * it) }.filter { it > today } }.orEmpty()
        if (coming.isNotEmpty()) Column { Section("and after that, roughly", ink); Flow(7) { for (d in coming) Chip(Days.prettyFull(d), Rose.soft, ink, 13) } }
        Column {
            Section("cycle length", ink)
            Lay(lifted = false) { Across(10) { IconBtn("minus", "shorter cycle", bg = Rose.soft, ink = ink) { length(maxOf(15, c.length - 1)) }; Down(0, Modifier.weight(1f), Alignment.CenterHorizontally) { T("${c.length} days", F.Show, 19, ink); Aside(if (S.cycleLength != null) "set by you" else if (c.estimated) "averaged from your history" else "default estimate", 15) }; IconBtn("plus", "longer cycle", bg = Rose.soft, ink = ink) { length(minOf(60, c.length + 1)) } } }
            if (S.cycleLength != null) ChipBtn("go back to averaging my history", C.sunk, C.said, Modifier.padding(top = 9.dp), icon = "refresh") { length(null) }
        }
        Aside("these dates are an average of what you logged, not medical advice or birth control.", wrap = true)
    } }
    val l = D.periods.sortedByDescending { it.start }
    val right: @Composable () -> Unit = { Down(9) {
        Section("history", ink)
        if (l.isEmpty()) Empty("nothing logged yet", art = { Art("cycle", 40) })
        for ((i, p) in l.withIndex()) key(p.id) {
            val gap = if (i + 1 < l.size) Days.between(l[i + 1].start, p.start) else null
            Lay { Across(10) { Art("cycle", 30, dy = 1); Down(0, Modifier.weight(1f).tap("edit the period from ${Days.prettyFull(p.start)}", quiet = true, radius = 12) { editPeriod(p) }) { T(range(p.start, p.end), F.Strong, 14.5, C.word); Aside((if (p.end == null) "not ended yet" else many(Days.between(p.start, p.end!!) + 1, "day")) + (gap?.let { " · $it days after the last" } ?: ""), 15) }; Bin("delete the period from ${Days.prettyFull(p.start)}") { store.act("period deleted") { deletePeriod(p.id) } } } }
        }
    } }
    Screen("cycle", wash(CycleTone), { Header("menstrual cycle", if (c.estimated) "averaging ${c.length} days" else if (c.lastStart != null) "counting on ${c.length} days" else "log a period to start", CycleTone, back, "cycle") }) { if (side) Beside(26, 1080, 1f to left, 1.1f to right) else Down(20) { left(); right() } }
}

// ------------------------------------------------------------ budget
@Composable fun Ui.BudgetPage() {
    val ink = Plum.ink
    val scope = budgetView.ifEmpty { D.budget.scope }
    fun m(n: Double) = Rules.money(n, S.currency)
    val per = Rules.perDay(D.budget, today)
    val r = Rules.range(scope, today, S.weekStart)
    val set = per * r.days
    val spent = Rules.spentIn(D.spends, r)
    val left = set - spent
    val over = left < 0
    val pct = if (set > 0) minOf(100.0, round(spent / set * 100)).toInt() else 0
    val gone = Rules.elapsed(r, today)
    val under = per * gone - spent
    val tone = if (under >= 0) Green else Gold
    val overview: @Composable () -> Unit = {
        if (set <= 0) Empty("no budget set", "say how much you plan to spend and AppleDHD tracks the rest. you can log spending without one too.", { Art("budget", 44) }) { ChipBtn("set a budget", Plum.color, Plum.onSolid, tall = 44, size = 15, icon = "plus") { editBudget() } }
        else Down(13) {
            Across(7) { for ((k, name) in listOf("day" to "today", "week" to "this week", "month" to "this month")) Scope(name, scope == k, Modifier.weight(1f)) { budgetView = k } }
            Lay(radius = 22, pad = PaddingValues(14.dp, 11.dp, 14.dp, 14.dp)) { Column {
                Aside("${if (over) "over budget" else "left"} ${if (scope == "day") "today" else "this $scope"}", 16.5, ink); T(m(abs(left)), F.Show, 30, if (over) Danger.ink else ink, tall = 1.18f)
                Bar(pct, if (over) Danger.color else if (pct > 80) Gold.color else Green.color, 15, Modifier.padding(top = 9.dp, bottom = 8.dp), Plum.soft)
                Across(8) { T("spent ${m(spent)}", F.Strong, 12.5, ink, Modifier.weight(1f)); Aside("of ${m(set)}", 15, ink) }
                Across(8, Modifier.padding(top = 11.dp).fillMaxWidth().background(tone.soft, RoundedCornerShape(14.dp)).padding(10.dp, 8.dp)) { Sign(if (under >= 0) "leaf" else "info", 16, tone.ink, weight = 2.6f); T("${m(abs(under))} ${if (under >= 0) "under" else "ahead of"} your pace", F.Strong, 13.5, tone.ink, Modifier.weight(1f), wrap = true); if (r.days > 1) Aside("day $gone of ${r.days}", 15, tone.ink) }
                if (D.budget.saving > 0) Aside("saving goal ${m(D.budget.saving)}", 15.5, ink, Modifier.padding(top = 10.dp))
            } }
        }
    }
    val l = D.spends.asReversed().sortedByDescending { it.date }
    val recent: @Composable () -> Unit = { Down(8) {
        Section("recent spending", ink)
        if (l.isEmpty()) Empty("nothing logged yet")
        for (s in if (allSpends) l else l.take(6)) key(s.id) {
            val part = if (per > 0) s.amount / per else 0.0
            Lay(pad = PaddingValues(13.dp, 5.dp, 11.dp, 6.dp)) { Across(10) { Dot(13, if (part <= 0.7) Green.color else if (part <= 1) Gold.color else Danger.color); Down(0, Modifier.weight(1f)) { T(m(s.amount), F.Strong, 14.5, C.word); Aside(Days.relative(s.date, today) + (s.label?.let { " · $it" } ?: ""), 14.5) }; Bin("delete spend of ${m(s.amount)}") { store.act("spend deleted") { deleteSpend(s.id) } } } }
        }
        if (l.size > 6) ChipBtn(if (allSpends) "show fewer" else "show all ${l.size}", Plum.soft, ink) { allSpends = !allSpends }
    } }
    val notes: @Composable () -> Unit = { Down(8) {
        var text by remember { mutableStateOf("") }
        fun add() { if (text.isNotBlank()) { val t = text; text = ""; store.act { addBudgetNote(Saved.newId(), t, today) } } }
        Section("notes · to buy, bought, remember", ink)
        Across(8) { Field(text, "e.g. bought bazar", "new budget note", Modifier.weight(1f), 50, F.Text, 15, enter = ::add) { text = it }; IconBtn("plus", "add note", size = 50, drawn = 20, bg = Plum.color, ink = Plum.onSolid, radius = 18, act = ::add) }
        val all = D.budgetNotes.sortedByDescending { it.date }
        for (n in all) key(n.id) { Lay(bg = if (n.done) C.sunk else C.paper, pad = PaddingValues(13.dp, 5.dp, 11.dp, 6.dp), lifted = !n.done) { Across(12) { Tick(n.done, "mark ${n.text} as ${if (n.done) "not done" else "done"}", Plum, size = 28, radius = 9) { if (!n.done) buzz(); store.act { toggleBudgetNote(n.id) } }; Down(0, Modifier.weight(1f)) { T(n.text, F.Strong, 14.5, if (n.done) C.said else C.word, wrap = true, struck = n.done); Aside(Days.relative(n.date, today), 14.5) }; Bin("delete note ${n.text}") { store.act("note deleted") { deleteBudgetNote(n.id) } } } } }
        if (all.isEmpty()) Empty("nothing noted yet")
        val done = all.count { it.done }
        if (done > 0) ChipBtn(if (done == 1) "clear the finished one" else "clear the $done finished", C.sunk, C.said, icon = "trash") { store.act("finished notes cleared") { clearDoneBudgetNotes() } }
    } }
    val foot: @Composable () -> Unit = { Down(10) { Footer("budget & saving goal", "pencil", ink) { editBudget() }; if (spent > 0) Footer("clear ${if (scope == "day") "today's" else "this $scope's"} spending", "refresh", Danger.ink) { store.act("spending cleared") { clearSpends(r.from, r.to) } } } }
    Screen("budget", wash(BudgetTone), { Header("budget planner", "spend within what you set", BudgetTone, back, "budget") { IconBtn("pencil", "budget settings", drawn = 18, ink = ink) { editBudget() } } }) {
        if (!side) Down(18) { overview(); SumPad(); recent(); notes(); foot() }
        else if (mode < Mode.Desk) Beside(26, 1320, 1f to { Down(18) { overview(); SumPad() } }, 1f to { Down(18) { recent(); notes(); foot() } })
        else Beside(26, 1320, 1f to { Down(18) { overview(); foot() } }, 1f to { SumPad() }, 1f to { Down(18) { recent(); notes() } })
    }
}
/** Adds up what was spent. */
@Composable private fun Ui.SumPad() = Down(10) {
    val ink = Plum.ink
    var label by remember { mutableStateOf("") }
    val v = Rules.total(sum)
    fun press(k: String) { sum = when (k) { "C" -> ""; "⌫" -> sum.dropLast(1); "−" -> "$sum-"; else -> sum + k }.take(40) }
    fun log() { if (v > 0) { val t = label; sum = ""; label = ""; buzz(); store.act("${Rules.money(v, S.currency)} logged") { logSpend(Saved.newId(), today, v, t) } } }
    Section("what did you spend?", ink)
    Lay(radius = 20, pad = PaddingValues(14.dp, 9.dp, 14.dp, 11.dp), lifted = false) { Down(0) { Aside(if (sum == "") "press the numbers, like 40+25+15" else sum.replace("-", " − ").replace("+", " + "), 15.5, ink); T(Rules.money(v, S.currency), F.Show, 26, ink, tall = 1.2f) } }
    Down(8) { for (row in listOf("789C", "456+", "123−", "0.d⌫")) Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) { for (ch in row) {
        val k = if (ch == 'd') "00" else "$ch"
        val c = if (k == "C") Danger.ink else ink
        Box(Modifier.weight(1f).tap(when (k) { "⌫" -> "backspace"; "C" -> "clear"; "−" -> "minus"; "+" -> "plus"; "." -> "point"; else -> k }, radius = 15) { press(k) }.height(52.dp).sticker(if (k == "+" || k == "−") Plum.soft else if (k == "C") Danger.soft else C.paper, 15, 2, lift), Alignment.Center) { if (k == "⌫") Sign("backspace", 19, c, weight = 2.6f) else T(k, F.Strong, 18, c, align = TextAlign.Center) }
    } } }
    Field(label, "what was it for? (optional)", "what the spending was for", tall = 48, f = F.Text, size = 15, enter = ::log) { label = it }
    Big(if (v > 0) "log ${Rules.money(v, S.currency)} for today" else "log spending", if (v > 0) Plum.color else Plum.soft, if (v > 0) Plum.onSolid else ink, Modifier.fillMaxWidth(), 52, 16, on = v > 0, act = ::log)
}
