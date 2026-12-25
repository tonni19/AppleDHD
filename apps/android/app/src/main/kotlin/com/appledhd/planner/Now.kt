package com.appledhd.planner

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import kotlinx.coroutines.delay

// What to do now. A list asks for a decision before anything can start; this makes the decision and leaves the way out open: start it, put it off without fuss, or see another.

fun hourOf(min: Int) = Days.clock(Shape.toClock(min))
private val Ui.onNow get() = Plan.now(D.tasks, today, now, D.timer, passed)

// ------------------------------------------------------------ what can be done with the task in hand
/** Ticking what the timer runs for ends the timer too, with its time kept. */
fun Planner.halted(id: String) = if (timer?.taskId == id) stopTimer(Days.now()) else this
fun Ui.toggle(t: PlanTask) { if (!t.done) buzz(); store.act { halted(t.id).toggleTask(t.id, t.date) } }
fun Ui.finished(t: PlanTask) { buzz(); store.act("done. nicely done.") { halted(t.id).toggleTask(t.id, t.date) }; if (here.name == "focus") pop() }
fun Ui.stopTimer() { store.act("time logged") { stopTimer(Days.now()) }; if (here.name == "focus") pop() }
fun Ui.longer() = store.act { extendTimer(5, Days.now()) }
fun Ui.begin(t: PlanTask) { puttingOff = ""; store.act { startWork(t.id, t.date, Plan.timerLength(t), Days.now()) }; if (!dayBeside) go("focus"); askForReminders() }
fun Ui.waveAway(id: String) {
    // Everything has been waved away once: start again from the top, with anything but this one.
    val all = passed + id
    val again = Plan.now(D.tasks, today, now, null, all)
    passed = if (again.kind == "pick" && again.task != null && again.task!!.id !in all) all else setOf(id)
}
fun Ui.putOff(t: PlanTask, to: String) {
    puttingOff = ""
    if (to == "tomorrow") { store.act("moved to tomorrow") { halted(t.id).moveTaskToDay(t.id, t.date, Days.add(today, 1), Saved.newId()) }; return }
    if (to == "someday") { store.act(if (t.session != null) "planned time removed" else if (t.repeat != null) "skipped for today" else "kept for some day") { if (t.session != null) halted(t.id).deleteTask(t.id) else halted(t.id).keepForSomeday(t.id, t.date) }; return }
    // Something with a time moves to the next free stretch from now; anything else simply waits further down.
    val at = t.time
    if (at != null && !t.due) {
        val own = Rules.rowId(t.id).first
        val length = Shape.length(t) ?: Plan.POINT
        val free = Plan.nextFree(D.tasks.filter { it.id != own }, length, S, maxOf(Days.now(), Days.at(today, at) + length * 60000.0))
        if (free?.first == today) { store.act("moved to ${Days.clock(free.second)}") { halted(t.id).moveTaskToDay(t.id, t.date, today, Saved.newId(), free.second) }; return }
    }
    waveAway(t.id); tell("fine. it waits further down.")
}

// ------------------------------------------------------------ the card
@Composable private fun Low(text: String) = T(text, F.Text, 14, C.said, wrap = true, tall = 1.35f)
/** The first thing on the page and the only card with a colour of its own: wherever you look first, this is what to do. */
@Composable fun Ui.NowCard() {
    val n = onNow
    val busy = n.task != null && !n.task!!.fixed
    val timer = D.timer
    Stand(Modifier.mark(this, "now").semantics { paneTitle = "right now" }, if (busy) C.lit else C.card) {
        if (n.kind == "timing" && n.task != null && timer != null) Timing(n.task!!, timer) else if (busy && n.kind != "soon") Offer(n, n.task!!) else Resting(n)
    }
}
@Composable private fun Ui.Offer(n: NowState, t: PlanTask) = Down(12) {
    val step = Rules.nextStep(t)
    val room = (n.until ?: 0) - min
    Down(0) {
        Aside(if (n.kind == "now") "right now" else if (n.next != null) "a good one for now" else "when you are ready", 18)
        Down(3, Modifier.tap(null, quiet = true, radius = 12) { editTask(t.id, t.date) }.fillMaxWidth()) {
            T(t.title, F.Show, 25, C.word, wrap = true, tall = 1.15f)
            Low(Say.whenIs(t) + if (n.kind == "now" && n.until != null) " · ${Days.howLong(room)} left" else if (n.kind == "pick" && n.next != null && n.until != null) " · ${Days.howLong(room)} until ${n.next!!.task.title}" else "")
        }
    }
    if (step != null) Across(10, Modifier.tap("tick off the step ${step.text}", radius = 16) { buzz(); store.act { toggleStep(t.id, step.id, t.date) } }.fillMaxWidth().sticker(C.paper, 16).padding(12.dp, 7.dp, 12.dp, 8.dp)) {
        Square(false); Down(0) { Aside(if (t.steps[0].id == step.id) "just the first step" else "the next step", 14.5); T(step.text, F.Strong, 15.5, C.word, wrap = true) }
    }
    Across(10) { Big("start · ${Days.howLong(Plan.timerLength(t))}", C.red, C.onRed, Modifier.weight(1.5f), 54, icon = "play") { begin(t) }; Big("done", C.paper, Green.ink, Modifier.weight(1f), 54, icon = "check") { finished(t) } }
    if (puttingOff == t.id) Flow(7) { for ((text, to) in listOf("later today" to "today", "tomorrow" to "tomorrow", "some day" to "someday")) ChipBtn(text, C.paper, C.title, size = 14) { putOff(t, to) }; Quiet("close", "never mind", drawn = 15) { puttingOff = "" } }
    else Row(Modifier.offset(y = (-2).dp).padding(horizontal = 0.dp)) { Link("not now", "clock", Modifier.offset(x = (-8).dp)) { puttingOff = t.id }; Spacer(Modifier.weight(1f)); if (n.others > 0) Link("show me another", "refresh", Modifier.offset(x = 8.dp)) { waveAway(t.id) } }
}
/** A class, a wait, or an empty day: nothing is asked, so nothing shouts. */
@Composable private fun Ui.Resting(n: NowState) {
    val t = n.task
    val until = n.until ?: min
    val wait = until - min
    val over = when (n.kind) { "now" -> "right now"; "soon" -> if (wait <= 10) "in ${Days.howLong(wait)}. time to get ready" else "free for ${Days.howLong(wait)}, then"; "clear" -> "all done"; else -> "a clear day" }
    val line = when (n.kind) { "now" -> "until ${hourOf(until)} · ${Days.howLong(wait)} left" + (n.next?.let { ", then ${it.task.title}" } ?: ""); "soon" -> "starts at ${hourOf(until)}"; "clear" -> "nothing is waiting for you today. rest counts too."; else -> "nothing planned today. add something small, or leave it free." }
    Across(13, Modifier.tap(null, quiet = true, radius = 14) { if (t == null) editTask(null, today) else editTask(t.id, t.date) }.fillMaxWidth().heightIn(54.dp)) {
        Art(if (n.kind == "clear") "logo" else "today", 54, dx = 2)
        Down(1, Modifier.weight(1f)) { Aside(over, 18, wrap = true); if (t != null) T(t.title, F.Show, 22, C.word, wrap = true, tall = 1.15f); Low(line) }
    }
}

// ------------------------------------------------------------ the timer
fun digits(seconds: Double): String { val s = maxOf(0.0, seconds).toLong(); return (if (s >= 3600) "${s / 3600}:" else "") + "${Days.two((s / 60 % 60).toInt())}:${Days.two((s % 60).toInt())}" }
/** Where a running timer stands. Worked out from the clock, so a sleeping phone cannot fall behind. */
class Run(t: WorkTimer, at: Double) {
    private val gone = maxOf(0.0, (at - t.startedAt) / 1000)
    private val all = t.minutes?.times(60.0)
    val up = all != null && gone >= all
    val part = if (all == null) 1.0 else maxOf(0.0, 1 - gone / all)
    val shown = if (all == null || up) gone else all - gone
}
/** The time, every second, for as long as something on the page asks for it. */
@Composable private fun ticking(t: WorkTimer): Run { val at by produceState(Days.now(), t) { while (true) { value = Days.now(); delay(1000 - (System.currentTimeMillis() - t.startedAt.toLong()).mod(1000L) + 5) } }; return Run(t, at) }
@Composable fun Elapsed(t: WorkTimer, f: F, size: Number, ink: androidx.compose.ui.graphics.Color) = T(digits(ticking(t).shown), f, size, ink, tall = 1.15f)

/** Time as a shape: the coloured part is what is left, and it shrinks, so how much remains can be seen without a sum. */
@Composable private fun Ring(t: WorkTimer, size: Int, m: Modifier = Modifier, inside: @Composable () -> Unit) = Box(m.size(size.dp), Alignment.Center) {
    val s = ticking(t)
    val ink = C.ink; val paper = C.paper; val sunk = C.sunk; val red = C.red
    Canvas(Modifier.matchParentSize()) {
        val d = this.size.width
        val thick = d * 0.09f
        val wide = d * 0.93f - thick
        val at = Offset((d - wide) / 2, (d - wide) / 2)
        drawCircle(ink, d * 0.495f); drawCircle(paper, d * 0.355f)
        drawCircle(sunk, wide / 2, style = Stroke(thick))
        if (!s.up && s.part > 0) drawArc(red, -90f, (360 * s.part).toFloat(), false, at, Size(wide, wide), style = Stroke(thick, cap = StrokeCap.Butt))
    }
    inside()
}
@Composable private fun Ui.Timing(t: PlanTask, timer: WorkTimer) = Down(13) {
    val s = ticking(timer)
    val step = Rules.nextStep(t)
    Across(14, Modifier.tap("${t.title}, open the timer", quiet = true, radius = 20) { go("focus") }.fillMaxWidth()) {
        Ring(timer, 104) { Elapsed(timer, F.Show, 20, C.word) }
        Down(0, Modifier.weight(1f)) { Aside(if (s.up) "time is up. how is it going?" else "you are on it", 18, wrap = true); T(t.title, F.Show, 21, C.word, wrap = true, tall = 1.15f); if (step != null) Low(step.text) }
    }
    Across(9) { Big("done", Green.solid, Green.onSolid, Modifier.weight(1.2f), 54, icon = "check") { finished(t) }; Big("5 more", C.paper, C.title, Modifier.weight(1f), 54, 15.5) { longer() }; Big("stop here", C.paper, C.title, Modifier.weight(1.1f), 54, 15.5) { stopTimer() } }
}
/** The running timer in the side bar: what is being timed, and a way to stop it from anywhere. */
class Timed(val timer: WorkTimer, val goal: Goal?, val task: PlanTask?) { val name = goal?.name ?: task!!.title }
fun Ui.timing(): Timed? { val w = D.timer ?: return null; val g = D.goals.firstOrNull { it.id == w.goalId }; val t = timed; return if (g == null && t == null) null else Timed(w, g, t) }
@Composable fun Ui.TimerChip(t: Timed) {
    fun there() { if (t.goal != null) select("goals") else if (dayBeside && here.name != "home") select("home") else if (here.name != "focus") go("focus") }
    if (!labels) { Down(1, Modifier.tap("timing ${t.name}, open it", radius = 14, act = ::there).sticker(Green.soft, 14, 2, lift).padding(6.dp, 5.dp), Alignment.CenterHorizontally) { Sign("clock", 15, Green.ink, weight = 2.8f); Elapsed(t.timer, F.Show, 13, Green.ink) }; return }
    Across(8, Modifier.fillMaxWidth().sticker(Green.soft, 18, 2, lift).padding(12.dp, 6.dp, 8.dp, 6.dp)) {
        Down(0, Modifier.weight(1f).tap("timing ${t.name}, open it", quiet = true, radius = 12, act = ::there)) { Elapsed(t.timer, F.Show, 19, Green.ink); Aside(t.name, 15, Green.ink) }
        ChipBtn("stop", C.paper, Green.ink, size = 14, f = F.Show, name = "stop timing ${t.name} and log it") { stopTimer() }
    }
}

// ------------------------------------------------------------ one thing and nothing else
val Ui.timed: PlanTask? get() { val w = D.timer ?: return null; val id = w.taskId ?: return null; return Rules.on(D.tasks, w.date ?: today).firstOrNull { it.id == id } ?: D.tasks.firstOrNull { it.id == Rules.rowId(id).first } }
@Composable fun Ui.FocusPage() {
    val t = timed ?: return
    val timer = D.timer ?: return
    val s = ticking(timer)
    val flat = mode == Mode.Low
    val r = LocalRoom.current
    // The screen stays on while the timer has the page to itself.
    val activity = androidx.activity.compose.LocalActivity.current
    DisposableEffect(activity) { (activity as Activity?)?.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); onDispose { activity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) } }
    val ring: @Composable () -> Unit = { Ring(timer, if (flat) 190 else 268) { Down(2, side = Alignment.CenterHorizontally) { Elapsed(timer, F.Show, if (flat) 36 else 50, C.word); Aside(if (s.up) "so far" else if (timer.minutes == null) "and counting" else "left", 17) } } }
    val steps: @Composable () -> Unit = { Down(7) { for (x in t.steps) { val done = Rules.stepDone(t, x); Across(11, Modifier.tap("${x.text}, ${if (done) "ticked" else "not ticked"}", radius = 16) { if (!done) buzz(); store.act { toggleStep(t.id, x.id, t.date) } }.fillMaxWidth().sticker(if (done) C.sunk else C.paper, 16, if (done) 0 else 2).padding(13.dp, 10.dp)) { Square(done, 24); T(x.text, F.Strong, 15.5, if (done) C.said else C.word, wrap = true, struck = done) } } } }
    val add: @Composable () -> Unit = {
        var text by remember { mutableStateOf("") }
        fun put() { if (text.isNotBlank()) { val x = text.trim(); text = ""; store.act { addStep(t.id, Step(Saved.newId(), x)) } } }
        Across(8) { Field(text, if (t.steps.isNotEmpty()) "another step" else "what is the first tiny step?", "add a step", Modifier.weight(1f), 46, F.Text, 15, 15, enter = ::put) { text = it }; IconBtn("plus", "add this step", size = 46, bg = Green.soft, ink = Green.ink, radius = 15, act = ::put) }
    }
    val act: @Composable () -> Unit = { Across(10) { Big("done", Green.solid, Green.onSolid, Modifier.weight(1.3f), 58, icon = "check", radius = 19) { finished(t) }; Big("5 more", C.paper, C.title, Modifier.weight(1f), 58, 16, radius = 19) { longer() }; Big("stop here", C.paper, C.title, Modifier.weight(1.1f), 58, 16, radius = 19) { stopTimer() } } }
    val mid = if (flat) TextAlign.Start else TextAlign.Center
    val words: @Composable () -> Unit = {
        T(t.title, F.Show, 27, C.word, Modifier.fillMaxWidth(), wrap = true, tall = 1.15f, align = mid, head = true)
        Aside(if (s.up) "that was ${Days.howLong(timer.minutes ?: 0)}. carry on, or call it done?" else t.note?.lineSequence()?.first()?.ifBlank { null } ?: "only this. everything else can wait.", 18, m = Modifier.fillMaxWidth(), wrap = true, align = mid)
    }
    Screen("focus", C.paper, { Header("one thing", null, NoteTone, { if (stack.size > 1) pop() else select("home") }) }, if (flat) 760 else 460) {
        // On its side a phone has no room for the buttons under the steps: there they come first, so ending is never out of sight.
        if (flat) Row(horizontalArrangement = Arrangement.spacedBy(30.dp)) { ring(); Down(12, Modifier.weight(1f)) { Down(3) { words() }; act(); if (t.steps.isNotEmpty()) steps(); add() } }
        else Column(Modifier.heightIn(min = maxOf(0.dp, r.h - r.top - r.foot - 130.dp - if (floored) 80.dp else 0.dp)), Arrangement.spacedBy(20.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { ring(); Down(5) { words() }; Down(10) { if (t.steps.isNotEmpty()) steps(); add() }; act(); Aside("stopping keeps the time you put in", m = Modifier.offset(y = (-6).dp)) }
    }
}
