package com.appledhd.planner

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import kotlin.math.abs

// Home, arranged for the room there is: what to do now and then the rest of today on a phone, the month over its cards with the day beside it on a tablet.

// ------------------------------------------------------------ what changes a task
/** Deleting one row of a repeating task takes only that day. The series goes from its own form, where it says so. */
fun Ui.remove(t: PlanTask) { if (t.repeat != null) store.act("just this one removed") { skipOccurrence(t.id, t.date) } else store.act(if (t.session != null) "planned time removed" else "task deleted") { deleteTask(t.id) } }
fun Ui.move(id: String, from: String, to: String) { if (from != to) store.act("moved to ${Days.relative(to, today)}") { moveTaskToDay(id, from, to, Saved.newId()) } }
fun Ui.bring(vararg ids: String) = store.act(if (ids.size == 1) "moved to today" else "${ids.size} moved to today") { bringTasksTo(ids.toList(), today) }

// ------------------------------------------------------------ the arrangements
@Composable fun Ui.Home() {
    val r = LocalRoom.current
    val art = S.artworkEnabled
    when (mode) {
        Mode.Phone -> Under("home", if (art) ({ CafeRoom() }) else null) { Down(14, Modifier.padding(14.dp, r.top + 10.dp, 18.dp, if (art) 8.dp else r.clear)) { PhoneHead(); NowCard(); Evening(); MissedCard(); SlippedLine(); TodayFlow(); Pinned(); Ahead(false); Someday(false) } }
        Mode.Low -> Row(Modifier.fillMaxSize(), Arrangement.spacedBy(4.dp)) { Pile("home", Modifier.weight(1f)) { NowCard(); SmallCalendar() }; Pile("home-rest", Modifier.weight(1f)) { Evening(); MissedCard(); SlippedLine(); TodayFlow(); Pinned(); Ahead(false); Someday(false); GoalsCard(false); CycleCard(false); BudgetCard(false); NotesCard(false) } }
        Mode.Tablet -> Under("home", if (art) ({ Box(Modifier.fillMaxWidth(), Alignment.BottomCenter) { Cafe(minOf(384.dp, r.w * 0.5f)) } }) else null) {
            Down(16, Modifier.padding(6.dp, r.top + 14.dp, 24.dp, 24.dp)) { Greeting(); NowCard(); Board(3); Balanced(1.15f) { DayCard(); Evening(); MissedCard(); SlippedCard(); Pinned(); Someday(true); Ahead(true); GoalsCard(true); CycleCard(true); BudgetCard(true); NotesCard(true) } }
        }
        else -> {
            val wide = mode == Mode.Wide
            val narrow = mode == Mode.TabletWide
            val aside = wide && (S.shows("upcoming") || S.shows("goals") || pinnable != null)
            Row(Modifier.fillMaxSize().padding(end = 8.dp), Arrangement.spacedBy(4.dp)) {
                Pile("home", Modifier.weight(1f)) {
                    if (narrow) Greeting()
                    Board(null)
                    Balanced { if (!wide) { Ahead(true); Pinned(); GoalsCard(true) }; Someday(true); CycleCard(true); BudgetCard(true); NotesCard(true) }
                }
                val day: @Composable ColumnScope.() -> Unit = { NowCard(); Evening(); MissedCard(); SlippedCard(); DayCard() }
                Box(Modifier.width(if (narrow) 350.dp else if (wide) 420.dp else 392.dp)) {
                    if (narrow && art) Under("home-day", { Box(Modifier.fillMaxWidth(), Alignment.BottomCenter) { Cafe(222.dp) } }) { Column(Modifier.padding(5.dp, r.top + 14.dp, 11.dp, 18.dp), Arrangement.spacedBy(16.dp), content = day) } else Pile("home-day", all = day)
                }
                if (aside) Pile("home-aside", Modifier.width(360.dp)) { Ahead(true); Pinned(); GoalsCard(true) }
            }
        }
    }
}
private const val BOTH = 2
/**
 * Two columns of cards. Each goes under the shorter one, so hiding a section never leaves a hole beside the others, and a last card that would stand alone on its line takes both.
 * Where they went is kept until home is opened again or a card comes or goes: a card that jumps across because another one grew is hard to follow.
 */
@Composable private fun Balanced(part: Float = 1f, all: @Composable () -> Unit) {
    val kept = remember { arrayOf(intArrayOf()) }
    Layout(all, Modifier.fillMaxWidth()) { cards, c ->
        val gap = 14.dp.roundToPx(); val between = 16.dp.roundToPx(); val even = 24.dp.roundToPx()
        val first = maxOf(0, ((c.maxWidth - between) * part / (part + 1)).toInt())
        val old = kept[0].takeIf { it.size == cards.size }
        val to = IntArray(cards.size)
        val ends = IntArray(2)
        val at = cards.mapIndexed { i, m ->
            val n = old?.get(i) ?: if (i == cards.lastIndex && abs(ends[0] - ends[1]) <= even) BOTH else if (ends[1] < ends[0]) 1 else 0
            to[i] = n
            val p = m.measure(Constraints.fixedWidth(if (n == BOTH) c.maxWidth else if (n == 0) first else maxOf(0, c.maxWidth - between - first)))
            val y = if (n == BOTH) maxOf(ends[0], ends[1]) else ends[n]
            if (n == BOTH) ends.fill(y + p.height + gap) else ends[n] += p.height + gap
            Triple(p, if (n == 1) first + between else 0, y)
        }
        kept[0] = to
        layout(c.maxWidth, maxOf(0, maxOf(ends[0], ends[1]) - gap)) { for ((p, x, y) in at) p.place(x, y) }
    }
}
/** A column that scrolls on its own, with room for the hard shadows its cards throw. */
@Composable private fun Ui.Pile(key: String, m: Modifier = Modifier, all: @Composable ColumnScope.() -> Unit) { val r = LocalRoom.current; Scroll(key, PaddingValues(5.dp, r.top + 14.dp, 11.dp, 26.dp + if (floored) 0.dp else r.foot), m, 16, all) }
/** A page with something at its very end, which stands at the foot of the screen when the page is short. */
@Composable private fun Ui.Under(key: String, foot: (@Composable () -> Unit)?, page: @Composable () -> Unit) = BoxWithConstraints(Modifier.fillMaxSize()) {
    val least = maxHeight
    Scroll(key, PaddingValues(0.dp)) { Column(Modifier.heightIn(min = least), Arrangement.SpaceBetween) { page(); foot?.invoke() } }
}

/** The day's name is the title: knowing where in the week you are is half of planning it. */
@Composable private fun Ui.PhoneHead() = Across(6, Modifier.padding(start = 4.dp)) {
    val d = Days.of(today)
    Down(0, Modifier.weight(1f)) { T(Days.LONG[Days.dow(today)], F.Show, 27, C.word, tall = 1.1f, head = true); Aside("${d.dayOfMonth} ${Days.MONTHS[d.monthValue - 1]}", 18, C.title) }
    if (S.streak) Box(Modifier.padding(end = 6.dp)) { Flame() }
    ArtBtn("search", "search") { go("search") }
}
/** What day it is and how much of it is left, for the arrangements whose side bar has no words. */
@Composable private fun Ui.Greeting() = Across(14, Modifier.heightIn(56.dp).padding(horizontal = 4.dp)) {
    val l = Rules.on(D.tasks, today)
    val left = l.count(Rules::open)
    val d = Days.of(today)
    Down(0, Modifier.weight(1f)) { T("${Days.LONG[Days.dow(today)]}, ${d.dayOfMonth} ${Days.MONTHS[d.monthValue - 1]}", F.Show, 30, C.word, tall = 1.1f, head = true); Aside(if (l.isEmpty()) "nothing planned today" else if (left > 0) "${many(left, "thing")} to go today" else "everything for today is done", 19, C.title) }
    if (S.streak) Flame()
}

// ------------------------------------------------------------ what every card is made of
/** A section of Home. Where there is little room it folds shut and its heading still says the one number that matters. */
@Composable fun Part(slot: String, tone: Tone, title: String, sum: String?, still: Boolean, open: Boolean, fold: () -> Unit, go: (() -> Unit)? = null, body: @Composable () -> Unit) {
    val shown = open || still
    Stand(pad = if (shown) PaddingValues(14.dp, 12.dp, 14.dp, 14.dp) else PaddingValues(14.dp, 9.dp)) {
        Down(12) {
            Across(10) {
                Across(10, Modifier.weight(1f).then(if (still) Modifier else Modifier.tap("$title, ${if (shown) "fold" else "unfold"}", quiet = true, radius = 14, act = fold)).heightIn(42.dp)) {
                    Art(slot, 32); Down(0, Modifier.weight(1f)) { T(title, F.Show, 18, tall = 1.2f, head = true); if (sum != null) Aside(sum, 15) }; if (!still) Sign(if (shown) "chevronUp" else "chevronDown", 17, C.said, weight = 2.8f)
                }
                if (go != null && shown) Box(Modifier.tap("open $title", radius = 14, act = go).size(42.dp).padding(2.dp).sticker(tone.bg, 12), Alignment.Center) { Sign("chevronRight", 15, tone.ink, weight = 3f) }
            }
            if (shown) body()
        }
    }
}
@Composable private fun Ui.Fold(key: String, slot: String, tone: Tone, title: String, sum: String?, still: Boolean, go: String? = null, body: @Composable () -> Unit) = Part(slot, tone, title, sum, still, S.collapsed[key] != true, { store.quiet { toggleCollapsed(key) } }, go?.let { { go(it) } }, body)
@Composable fun More(n: Int, tail: String = "") { if (n > 0) Aside("+$n more$tail", 15, m = Modifier.fillMaxWidth(), align = TextAlign.Center) }

// ------------------------------------------------------------ gentle offers
@Composable private fun Suggest(title: String, says: String, act: String, run: () -> Unit) = Stand(pad = PaddingValues(14.dp, 9.dp, 10.dp, 9.dp)) { Across(11) { Down(0, Modifier.weight(1f)) { T(title, F.Show, 16, wrap = true, tall = 1.2f); Aside(says, wrap = true) }; ChipBtn(act, C.pale, C.said, tall = 44, size = 14, act = run) } }
/** Planned work that went by unused gets a new time in one press instead of a red mark. */
@Composable private fun Ui.MissedCard() { val t = Plan.missed(D.tasks, today, min, D.timer).firstOrNull() ?: return; Suggest("time for ${t.title} went by", "plans move. want a new time for it?", "find one") { findTime(t.id) } }
/** In the evening, once, an offer to close the day. */
@Composable private fun Ui.Evening() { if (min >= 19 * 60 && S.wrapped != today && Rules.on(D.tasks, today).isNotEmpty()) Suggest("close the day?", "see what you did, and give the rest a place", "have a look") { closeDay() } }

// ------------------------------------------------------------ slipped past
private fun Ui.ago(t: PlanTask) = Days.between(Rules.lastDay(t), today).let { if (it == 1) "yesterday" else "$it days ago" }
private fun slid(n: Int) = if (n == 1) "one thing slipped past" else "$n things slipped past"
private fun wanted(n: Int) = "it happens. still want ${if (n == 1) "it" else "them"}?"
@Composable private fun Ui.SlippedRow(t: PlanTask, acts: Boolean) = Lay(radius = 16, pad = PaddingValues(if (acts) 12.dp else 10.dp, 3.dp, 9.dp, 3.dp), lifted = false) {
    Across(7) {
        if (!acts) Tick(false, "mark ${t.title} as done", catOf(t.cat), size = 28) { toggle(t) }
        Column(Modifier.weight(1f).tap(null, quiet = true, radius = 10) { editTask(t.id, t.date) }.heightIn(42.dp), Arrangement.Center) { T(t.title, F.Strong, 14.5, C.word); Aside(ago(t), 14.5) }
        if (acts) { ChipBtn("did it", Green.soft, Green.ink, tall = 40, size = 13, name = "did ${t.title}", tight = false) { toggle(t) }; ChipBtn("today", C.pale, C.said, tall = 40, size = 13, name = "do ${t.title} today") { bring(t.id) } }
        Bin("let ${t.title} go") { remove(t) }
    }
}
/** One-off tasks whose day went by, said gently and one press away from being today's. */
@Composable private fun Ui.SlippedCard() {
    val all = Rules.slipped(D.tasks, today)
    val n = all.size
    if (n > 0) Stand(pad = PaddingValues(14.dp, 10.dp, 12.dp, 12.dp)) { Down(8) { Across(10) { Down(0, Modifier.weight(1f)) { T(slid(n), F.Show, 17, wrap = true, tall = 1.2f, head = true); Aside(wanted(n), wrap = true) }; ChipBtn(if (n == 1) "bring it back" else "all to today", C.pale, C.said, tall = 44, size = 14, icon = "sun") { bring(*all.map { it.id }.toTypedArray()) } }; for (t in all.take(2)) key(t.id) { SlippedRow(t, false) }; More(n - 2) } }
}
/** The same offer folded to one line: old things must never push today off a short page. */
@Composable private fun Ui.SlippedLine() {
    val all = Rules.slipped(D.tasks, today)
    val n = all.size
    if (n == 0) return
    val on = "slipped" in open
    Stand(pad = PaddingValues(14.dp, 7.dp, 10.dp, if (on) 12.dp else 7.dp)) {
        Down(8) {
            Across(9) {
                Across(8, Modifier.weight(1f).tap("${slid(n)}, ${if (on) "fold" else "unfold"}", quiet = true, radius = 12) { unfold("slipped") }.heightIn(46.dp)) { Column(Modifier.weight(1f, false)) { T(slid(n), F.Show, 16, tall = 1.2f, head = true); Aside(wanted(n)) }; Sign(if (on) "chevronUp" else "chevronDown", 15, C.said, weight = 2.8f) }
                ChipBtn(if (n == 1) "today" else "all today", C.pale, C.said, tall = 44, size = 14) { bring(*all.map { it.id }.toTypedArray()) }
            }
            if (on) { for (t in all.take(12)) key(t.id) { SlippedRow(t, true) }; More(n - 12) }
        }
    }
}

// ------------------------------------------------------------ today, in order
/** What is left of today as the day will go: what has a time in its place, the free time between, then what can be done whenever. Whatever the card above is about is left out, so nothing is on the page twice. */
@Composable private fun Ui.TodayFlow() {
    if (!S.shows("today")) return
    val n = Plan.now(D.tasks, today, now, D.timer, passed)
    val taken = if (n.kind == "clear" || n.kind == "free") null else n.task?.id
    val on = Rules.on(D.tasks, today)
    val ahead = Plan.agenda(D.tasks, today, S, min).filter { it.kind == "free" || it.task!!.id != taken }
    val any = Plan.loose(D.tasks, today).filter { !it.done && it.id != taken && !(it.due && it.time != null) }
    // Its time went by and it was not ticked: still today's, and nothing to be sorry about.
    val listed = ahead.mapNotNull { it.task?.id }.toSet()
    val earlier = on.filter { t -> !t.done && !t.fixed && t.time != null && !t.due && t.id != taken && t.id !in listed && any.none { it.id == t.id } }
    val done = on.filter { it.done }
    val real = ahead.any { it.kind != "free" }
    if (!real && any.size + earlier.size + done.size == 0) return
    val head: @Composable (String, Boolean) -> Unit = { text, link -> Across(6, Modifier.heightIn(44.dp).padding(start = 4.dp)) { T(text, F.Show, 18, C.word, Modifier.weight(1f), head = true); if (link) Link("whole day", "chevronRight", ink = C.title, after = true) { openDay(today) } } }
    Stand(Modifier.mark(this, "today"), pad = PaddingValues(11.dp, 5.dp, 13.dp, 7.dp)) {
        Column {
            if (real) { head("the rest of today", true); for ((i, e) in ahead.withIndex()) key(e.key) { Moment(e, i == ahead.lastIndex) } }
            if (any.size + earlier.size > 0) { head(if (earlier.isNotEmpty()) "still open today" else if (taken != null || real) "any time today" else "today", !real); Down(9, Modifier.padding(bottom = 8.dp)) { for (t in earlier + any) key(t.id) { TaskRow(t, today) } } }
            if (done.isNotEmpty()) {
                val shown = "done" in open
                Across(8, Modifier.tap("${done.size} done today, ${if (shown) "fold" else "unfold"}", quiet = true, radius = 12) { unfold("done") }.fillMaxWidth().heightIn(44.dp).padding(horizontal = 6.dp)) { Sign("check", 16, C.title, weight = 3f); T("${done.size} done today", F.Soft, 15.5, m = Modifier.weight(1f)); Sign(if (shown) "chevronUp" else "chevronDown", 16, C.said, weight = 2.8f) }
                if (shown) Down(9, Modifier.padding(top = 4.dp, bottom = 6.dp)) { for (t in done) key(t.id) { TaskRow(t, today) } }
            }
        }
    }
}
/** One moment of the day: the hour on the left, a line running down to the next one. */
@Composable private fun Ui.Moment(e: Entry, last: Boolean) {
    val free = e.kind == "free"
    val current = e.kind == "block" && e.at <= min
    val thread = C.ink.copy(alpha = 0.35f)
    Row(Modifier.fillMaxWidth()) {
        T(if (current) "now" else hourOf(e.at), F.Strong, 12.5, if (current) C.redInk else if (free) C.said else C.title, Modifier.width(60.dp).padding(top = if (free) 13.dp else 15.dp), align = TextAlign.End, snug = true)
        Box(Modifier.width(26.dp).height(if (free) 51.dp else 62.dp).drawBehind { if (!last) drawLine(thread, Offset(size.width / 2, 24.dp.toPx()), Offset(size.width / 2, size.height + 22.dp.toPx()), 2.5.dp.toPx()) }, Alignment.TopCenter) { if (free) Dot(8, C.faint, Modifier.offset(y = 17.dp)) else Dot(12, if (current) C.red else C.paper, Modifier.offset(y = 18.dp), 2, if (current) C.red else C.edge) }
        Box(Modifier.weight(1f).padding(bottom = 9.dp)) {
            if (free) Across(7, Modifier.tap("free for ${Days.howLong(e.end - e.at)}, add something", radius = 15) { editTask(null, today, Shape.toClock((e.at + 14) / 15 * 15)) }.fillMaxWidth().height(42.dp).dashed(15, deep = 0.4f, line = 2.5f).padding(horizontal = 12.dp)) { Aside("free for ${Days.howLong(e.end - e.at)}", 16.5, C.title, Modifier.weight(1f)); Sign("plus", 14, C.said, weight = 3f) }
            else {
                val t = e.task!!
                val step = Rules.nextStep(t)
                Across(8, Modifier.fillMaxWidth().sticker(if (t.fixed) C.sunk else C.paper, 17, if (t.fixed) 0 else 2, if (t.fixed) null else lift).padding(12.dp, 5.dp, 10.dp, 6.dp)) {
                    Column(Modifier.weight(1f).tap(null, quiet = true, radius = 10) { editTask(t.id, t.date) }.heightIn(46.dp), Arrangement.Center) {
                        T(t.title, F.Strong, 15.5, C.word, wrap = true)
                        T((if (e.kind == "due") "due ${hourOf(e.at)}" else if (e.block!!.guessed) Say.whenIs(t) else "${Say.whenIs(t)} · ${Days.howLong(e.end - e.at)}") + if (t.session == null) "" else " · planned time", F.Text, 12.5, C.said, wrap = true, tall = 1.35f)
                        if (step != null) Aside("next: ${step.text}", 15, wrap = true)
                    }
                    if (!t.fixed) Tick(false, "mark ${t.title} as done", catOf(t.cat), size = 28) { toggle(t) }
                }
            }
        }
    }
}

// ------------------------------------------------------------ some day
/** Things without a date. They ask for nothing; each can be brought to today in one press. */
@Composable private fun Ui.Someday(still: Boolean) {
    val all = Rules.someDay(D.tasks)
    if (all.isEmpty()) return
    val most = if (still) 6 else 30
    Part("moon", Plain, "some day", "${if (all.size == 1) "one thing" else "${all.size} things"}, no hurry", still, "someday" in open, { unfold("someday") }) {
        Down(8) {
            for (t in all.take(most)) key(t.id) { Lay(radius = 16, pad = PaddingValues(12.dp, 3.dp, 7.dp, 3.dp), lifted = false) { Across(7) { Column(Modifier.weight(1f).tap(null, quiet = true, radius = 10) { editTask(t.id, t.date) }.heightIn(42.dp), Arrangement.Center) { T(t.title, F.Strong, 14.5, C.word, wrap = true) }; ChipBtn("today", C.pale, C.said, name = "do ${t.title} today") { bring(t.id) } } } }
            More(all.size - most)
        }
    }
}

// ------------------------------------------------------------ the note that was pinned
private val Ui.pinnable: Note? get() = if (S.shows("notes")) D.lists.firstOrNull { it.id == S.pinnedNote } else null
@Composable private fun Ui.Pinned() {
    val n = pinnable ?: return
    val (total, done) = Lines.progress(n.text, n.checked)
    val items = Lines.of(n.text, n.checked).filter { it.item }.take(5)
    Stand(pad = PaddingValues(14.dp, 11.dp, 14.dp, 14.dp)) {
        Down(10) {
            Across(10, Modifier.tap(null, quiet = true, radius = 14) { go("note", n.id) }.fillMaxWidth().heightIn(42.dp)) { Box(Modifier.size(32.dp).sticker(NoteTone.bg, 11), Alignment.Center) { Sign("pin", 15, NoteTone.ink, weight = 2.7f) }; Down(0, Modifier.weight(1f)) { T(n.title, F.Show, 17, tall = 1.2f, head = true); if (total > 0) Aside("$done of $total ticked", 15) }; Sign("chevronRight", 16, C.said, weight = 2.8f) }
            if (n.kind == "board") { if (n.stickies.isEmpty()) Aside("empty board") else Flow(6) { for (s in n.stickies.sortedBy { it.order }.take(4)) T(s.text, F.Text, 12.5, TintInk[s.color % 6], Modifier.widthIn(max = 280.dp).sticker(Tint[s.color % 6], 12).padding(10.dp, 5.dp)) } }
            else if (items.isNotEmpty()) Down(7) { for (l in items) Across(9, Modifier.tap("${l.label}, ${if (l.checked) "ticked" else "not ticked"}", radius = 14) { if (!l.checked) buzz(); store.act { setListContent(n.id, n.text, Lines.toggle(n.checked, l.index)) } }.fillMaxWidth().heightIn(42.dp).sticker(if (l.checked) C.sunk else C.paper, 14, if (l.checked) 0 else 2).padding(horizontal = 10.dp)) { Square(l.checked); T(l.label.ifEmpty { "—" }, F.Text, 14, if (l.checked) C.said else C.word, struck = l.checked) } }
            else Aside(n.text.trim().lineSequence().first().ifEmpty { "empty page" })
        }
    }
}

// ------------------------------------------------------------ what is coming
@Composable private fun Ui.Ahead(still: Boolean) {
    if (!S.shows("upcoming")) return
    val most = if (still) 6 else 4
    // Today has a list of its own. And the next turn of something is news; the ones after it are not.
    val all = Rules.upcoming(D.tasks, now, S.upcomingDays).filter { !S.shows("today") || it.date > today }.distinctBy { it.id }
    if (!still && all.isEmpty()) return
    val shown = still || S.collapsed["upcoming"] != true
    Fold("upcoming", "upcoming", NoteTone, "upcoming", if (shown) null else "next: ${all[0].title}", still) {
        if (all.isEmpty()) Empty("nothing ahead", "the next ${S.upcomingDays} days are clear")
        else Down(9) {
            for (t in all.take(most)) key(t.id) {
                val soon = Days.between(today, t.date) <= 1          // the strong colour is kept for what is nearly here; when everything has it nothing does
                Lay(Modifier.tap(null, radius = 18) { editTask(t.id, t.date) }) { Across(11) { Dot(13, catOf(t.cat).color); Down(0, Modifier.weight(1f)) { T(t.title, F.Strong, 15, C.word); Aside(Days.relative(t.date, today), 15) }; Chip(Days.dueIn(t.date, t.time, now, today), if (soon) Danger.soft else C.sunk, if (soon) Danger.ink else C.said) } }
            }
            More(all.size - most, " in the next ${S.upcomingDays} days")
        }
    }
}
@Composable private fun Ui.GoalsCard(still: Boolean) {
    if (!S.shows("goals")) return
    val l = D.goals.filter { !it.archived }
    Fold("goals", "goals", GoalTone, "extra goals", if (l.isEmpty()) "none yet" else "${l.count { (it.log[today] ?: 0.0) > 0 }} of ${l.size} logged today", still, "goals") {
        if (l.isEmpty()) Empty("no goals yet", "open goals to set one")
        else Down(9) { for (g in l.take(4)) key(g.id) { val s = Rules.stats(g, today); val some = s.todayHours > 0; Lay(Modifier.tap(null, radius = 18) { go("goals") }) { Across(10) { Art("goals", 28); Down(5, Modifier.weight(1f)) { T(g.name, F.Strong, 14.5, C.word); Bar(s.pct, Green.color, 10) }; Chip(if (some) "${Rules.num(s.todayHours)}h" else "—", if (some) Green.soft else C.sunk, if (some) Green.ink else C.said) } } } }
    }
}
/** Where the cycle stands, in the same few words everywhere. */
fun cycleSays(c: CycleInfo, otherwise: String = "nothing logged"): String { val n = c.daysUntilNext; return if (c.ongoing != null) "day ${c.dayOfCycle}, ongoing" else if (n == null) otherwise else if (n == 0) "expected today" else if (n < 0) "expected ${many(-n, "day")} ago" else "${many(n, "day")} to next" }
@Composable private fun Ui.CycleCard(still: Boolean) {
    if (!S.shows("cycle")) return
    val c = Rules.cycle(D.periods, S.cycleLength, today)
    val ink = Rose.ink
    Fold("cycle", "cycle", CycleTone, "menstrual cycle", cycleSays(c), still, "cycle") {
        if (c.lastStart == null) Empty("nothing logged", "open cycle to log your first period")
        else Lay(lifted = false, pad = PaddingValues(12.dp, 10.dp, 12.dp, 12.dp)) { Down(0) { Aside(if (c.ongoing != null) "period ongoing" else if ((c.daysUntilNext ?: 0) < 0) "was expected" else "next expected", 16, ink); T(if (c.ongoing != null) "day ${c.dayOfCycle}" else Days.relative(c.nextStart!!, today), F.Show, 22, ink); Flow(6, Modifier.padding(top = 7.dp)) { Chip("${c.length} day cycle", Rose.soft, ink); Chip("~${c.duration} day period", Rose.soft, ink) } } }
    }
}
@Composable private fun Ui.BudgetCard(still: Boolean) {
    if (!S.shows("budget")) return
    val r = Rules.range(D.budget.scope, today, S.weekStart)
    val set = Rules.perDay(D.budget, today) * r.days
    val spent = Rules.spentIn(D.spends, r)
    val left = set - spent
    val over = left < 0
    val pct = if (set > 0) minOf(100.0, round(spent / set * 100)).toInt() else 0
    fun m(n: Double) = Rules.money(n, S.currency)
    Fold("budget", "budget", BudgetTone, "budget", if (set > 0) "${m(abs(left))} ${if (over) "over" else "left"} this ${D.budget.scope}" else "not set up", still, "budget") {
        if (set <= 0) Empty("no budget set", "open budget to set one up")
        else Lay(lifted = false, pad = PaddingValues(12.dp, 10.dp, 12.dp, 11.dp)) { Down(0) { Aside("${if (over) "over budget" else "left"} this ${D.budget.scope}", color = Plum.ink); T(m(abs(left)), F.Show, 24, if (over) Danger.ink else Plum.ink); Bar(pct, if (over) Danger.color else if (pct > 80) Gold.color else Green.color, 13, Modifier.padding(top = 7.dp, bottom = 6.dp), Plum.soft); T("spent ${m(spent)} of ${m(set)}", F.Strong, 12.5, Plum.ink) } }
    }
}
fun noteSays(l: Note): String { val n = l.text.split('\n').count { it.isNotBlank() }; return if (l.kind == "board") if (l.stickies.isNotEmpty()) many(l.stickies.size, "sticky", "stickies") else "empty board" else if (n > 0) many(n, "line") else "empty page" }
@Composable private fun Ui.NotesCard(still: Boolean) {
    if (!S.shows("notes")) return
    Fold("notes", "notes", NoteTone, "notepad", if (D.lists.isNotEmpty()) many(D.lists.size, "note") else "none yet", still, "notes") {
        if (D.lists.isEmpty()) Empty("no notes yet", "open the notepad to start one")
        else Down(8) { for ((i, l) in D.lists.sortedByDescending { it.updatedAt }.take(4).withIndex()) key(l.id) { Lay(Modifier.tap(null, radius = 18) { go("note", l.id) }) { Across(10) { Dot(14, Pins[i % 4]); Down(0, Modifier.weight(1f)) { T(l.title, F.Show, 15); Aside(noteSays(l), 14.5) }; Sign("chevronRight", 15, C.said, weight = 2.8f) } } } }
    }
}

// ------------------------------------------------------------ the streak
fun flameOf(s: StreakInfo) = if (s.activeToday) "flame" else if (s.current > 0) "flame-low" else "flame-out"
private var streakShown: Int? = null
/** The flame: burning when today counts, low while it still could, a curl of smoke when there is none. Still, except for the one moment the count goes up. */
@Composable fun Ui.Flame() {
    val s = Rules.streak(D.activeDays, today)
    val k = remember { Animatable(1f) }
    LaunchedEffect(s.current) { val grew = streakShown != null && s.current > streakShown!!; streakShown = s.current; if (grew) { k.snapTo(0.7f); k.animateTo(1f, spring(0.4f, Spring.StiffnessMediumLow)) } }
    Box(Modifier.mark(this, "streak").size(52.dp).semantics(true) { contentDescription = "${s.current} day streak" }) {
        Art(flameOf(s), 52, Modifier.graphicsLayer { scaleX = k.value; scaleY = k.value; transformOrigin = TransformOrigin(0.5f, 1f) })
        Box(Modifier.align(Alignment.BottomEnd).offset(5.dp, 2.dp).widthIn(22.dp).height(21.dp).sticker(if (s.activeToday) C.ink else C.said, 11, 2, ink = C.paper).padding(horizontal = 5.dp), Alignment.Center) { T("${s.current}", F.Show, if (s.current > 99) 11.5 else 13, C.onRed, tall = 1.2f) }
    }
}

// ------------------------------------------------------------ the rest, on a phone
/** Everything without a place in the bar, each saying how it stands so it need not be opened to find out. */
@Composable fun Ui.MorePage() = Screen("more", C.card, { Header("more", null, Brand, null, "apples") }) {
    Down(11) {
        val item: @Composable (String, String, String, () -> Unit) -> Unit = { slot, title, says, act -> Lay(Modifier.tap("$title: $says", radius = 22, act = act).heightIn(72.dp), radius = 22, pad = PaddingValues(14.dp, 11.dp)) { Across(13) { Art(slot, 42); Down(0, Modifier.weight(1f)) { T(title, F.Show, 18.5, C.word, tall = 1.2f); Aside(says, 16) }; Sign("chevronRight", 17, C.said, weight = 2.8f) } } }
        for (k in Settings.PICKABLE.filter { S.shows(it) && it !in shownTabs }) when (k) {
            "goals" -> { val l = D.goals.filter { !it.archived }; item("goals", "goals", if (l.isNotEmpty()) "${l.count { (it.log[today] ?: 0.0) > 0 }} of ${l.size} logged today" else "hours you want to put in") { go("goals") } }
            "notes" -> item("notes", "notepad", if (D.lists.isNotEmpty()) many(D.lists.size, "note") else "lists, boards and quick notes") { go("notes") }
            "budget" -> item("budget", "budget", stands("budget")?.let { "$it this ${D.budget.scope}" } ?: "spend within what you set") { go("budget") }
            else -> item("cycle", "cycle", cycleSays(Rules.cycle(D.periods, S.cycleLength, today), "log a period to start")) { go("cycle") }
        }
        item("today", "close the day", "what you did, and a place for the rest") { closeDay() }
        item("search", "search", "tasks, notes, goals and spending") { go("search") }
        item("settings", "settings", "your day, reminders, look and backups") { go("settings") }
    }
}
