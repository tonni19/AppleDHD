@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
package com.appledhd.planner

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import androidx.compose.ui.zIndex
import com.appledhd.planner.core.*
import kotlinx.coroutines.delay

// The frame round every page: the wall and the café, the bars, what opens on top, and the one message at the foot.

val LocalRoom = staticCompositionLocalOf { Room(411.dp, 891.dp, 0.dp, 0.dp, 0.dp, 0.dp) }
/** The strip along the foot that the café stands on. Pages end at its line: what is further down waits behind it. */
private val Room.floor: Dp get() = maxOf(32.dp, foot + 14.dp)
/** Where a phone's bar ends, over the gesture line. */
private val Room.under: Dp get() = maxOf(12.dp, foot + 4.dp)
/** What the last thing on a phone's page has to stay clear of. */
val Room.clear: Dp get() = under + 110.dp
private val ease = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

@Composable fun Ui.Shell() {
    scope = rememberCoroutineScope()
    if (C.on.name != S.look) C.on = Look.of(S.look)
    LaunchedEffect(Unit) { while (true) { clock(); delay(1000 - System.currentTimeMillis() % 1000 + 20) } }
    // When the time that was set is up somebody may be on another page, so it is said there too.
    val w = D.timer
    LaunchedEffect(w) { if (w?.taskId != null && w.minutes != null) { val left = w.startedAt + w.minutes!! * 60000.0 - Days.now(); if (left > 0) { delay(left.toLong()); tell("the time is up. carry on, or call it done?", "open") { if (here.name != "focus") go("focus") } } } }
    LaunchedEffect(Unit) { if (!S.guideSeen && here.name == "home" && !touring) startTour() }
    BackHandler(canBack) { back() }
    val density = LocalDensity.current
    val bars = WindowInsets.systemBars.union(WindowInsets.displayCutout).asPaddingValues()
    val typing = WindowInsets.ime.getBottom(density) > 0
    BoxWithConstraints(Modifier.fillMaxSize().background(C.wall)) {
        val dir = androidx.compose.ui.unit.LayoutDirection.Ltr
        val r = Room(maxWidth, maxHeight, bars.calculateTopPadding(), bars.calculateBottomPadding(), bars.calculateLeftPadding(dir), bars.calculateRightPadding(dir))
        fit(Ui.modeOf((r.w - r.left - r.right).value, (r.h - r.top).value))
        CompositionLocalProvider(LocalRoom provides r, LocalSee provides S.cardOpacity.toFloat()) {
            val p = page
            val covered = sheets.isNotEmpty() || touring
            Box(Modifier.fillMaxSize().then(if (covered) Modifier.clearAndSetSemantics { } else Modifier)) {
                if (floored) Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(minOf(r.h * 0.56f, 560.dp)).background(fades(0.72f)))
                Box(Modifier.fillMaxSize().padding(start = r.left + sideWide, end = r.right, bottom = if (floored) r.floor else 0.dp).then(if (side && typing) Modifier.imePadding() else Modifier)) {
                    key(p.name, p.param.takeIf { p.name == "note" && !noteBeside }) { Box(Modifier.fillMaxSize().enter(10.dp, 220)) { Page(p) } }
                    // The home pages roll under the status bar. The wall comes down over them there, so the two are never read through each other.
                    if (p.name == "home" && r.top > 0.dp) Box(Modifier.fillMaxWidth().height(r.top + 6.dp).background(Brush.verticalGradient(0f to C.wall, 0.8f to C.wall, 1f to C.wall.copy(alpha = 0f))))
                }
                if (floored) Ground(r.floor, 2.8f, Modifier.align(Alignment.BottomCenter))
                if (side) SideBar() else if (p.name !in ALONE && !typing) TabBar(Modifier.align(Alignment.BottomCenter))
            }
            Carried()
            for ((i, s) in sheets.withIndex()) key(s) { Opened(s, i == sheets.lastIndex) }
            if (!touring) Said(Modifier.align(Alignment.BottomCenter))
            if (touring) Tour()
        }
    }
    LaunchedEffect(here, side) { if (here.name == "search" && side) openSearch() }
}
private val ALONE = setOf("note", "settings", "focus")
val Ui.sideWide: Dp get() = when (mode) { Mode.Phone -> 0.dp; Mode.Low -> 68.dp; Mode.Desk, Mode.Wide -> if (labels) 256.dp else 96.dp; else -> 96.dp }

@Composable private fun Ui.Page(p: Place) = when (p.name) {
    "goals" -> GoalsPage(); "cycle" -> CyclePage(); "budget" -> BudgetPage(); "notes" -> Notebook(null); "note" -> Notebook(p.param); "settings" -> SettingsPage(); "day" -> DayPage(p.param ?: today); "search" -> SearchPage(); "calendar" -> CalendarPage(); "more" -> MorePage(); "focus" -> FocusPage(); else -> Home()
}

/** Rises a little and settles. Android's own setting for animations switches it off. */
fun Modifier.enter(from: Dp, ms: Int) = composed { val a = remember { Animatable(0f) }; LaunchedEffect(Unit) { a.animateTo(1f, tween(ms, easing = ease)) }; graphicsLayer { alpha = minOf(1f, 0.35f + a.value); translationY = from.toPx() * (1 - a.value) } }
/** Remembers where this is on the screen, for the walk around. */
fun Modifier.mark(ui: Ui, name: String) = composed { DisposableEffect(name) { onDispose { ui.marks.remove(name) } }; onGloballyPositioned { ui.marks[name] = Rect(it.positionInRoot(), it.size.toSize()) } }

// ------------------------------------------------------------ the café
@Composable fun fades(by: Float) = Brush.verticalGradient(0f to C.on.room.copy(alpha = 0f), by to C.on.room, 1f to C.on.room)
private val edge by lazy { PathParser().parsePathString("M -5 5.4 C 120 3.6 210 6.6 340 5 C 470 3.4 560 4 690 5.8 C 820 7.6 930 3.8 1040 5.2 C 1150 6.6 1160 6 1205 4.6").toPath() }
/** The floor, with a line drawn by hand along its edge. */
@Composable fun Ground(tall: Dp, line: Float, m: Modifier = Modifier) { val c = C.on.ground; Canvas(m.fillMaxWidth().height(tall)) { drawRect(c); scale(size.width / 1200f, 1.dp.toPx(), Offset.Zero) { translate(0f, -5f) { drawPath(edge, C.line, style = Stroke(line, cap = StrokeCap.Round)) } } } }
/** The café, with its feet over the edge of the floor it stands on. */
@Composable fun Cafe(tall: Dp, m: Modifier = Modifier, sunk: Boolean = true) = Picture("cafe", tall, m.size(tall * (1080f / 760f), tall).graphicsLayer { if (sunk) translationY = tall.toPx() * 0.0633f })
/** The whole café with its own wall and floor, after the last card of a phone's page and behind its bar. */
@Composable fun CafeRoom() {
    val r = LocalRoom.current
    val high = minOf(r.w, 560.dp) * (760f / 1080f)
    val under = 84.dp + r.under
    Box(Modifier.fillMaxWidth().background(fades(0.46f)), Alignment.BottomCenter) { Ground(under + high * 0.0633f, 3.4f); Cafe(high, Modifier.padding(top = 34.dp, bottom = under).height(high), false) }
}

// ------------------------------------------------------------ pages
/** A place that scrolls. Where it stood is kept, so ticking something off never throws you back to the top. */
@Composable fun Ui.Scroll(key: String, pad: PaddingValues, m: Modifier = Modifier, gap: Number = 0, all: @Composable ColumnScope.() -> Unit) = Column(m.fillMaxSize().verticalScroll(scroll(key)).padding(pad), Arrangement.spacedBy(gap.toFloat().dp), content = all)

/** The bar at the top of a screen, in its section's own colour. */
@Composable fun Ui.Header(title: String, sub: String?, tone: Tone, back: (() -> Unit)?, art: String? = null, acts: (@Composable RowScope.() -> Unit)? = null) {
    val r = LocalRoom.current
    val row: @Composable () -> Unit = {
        Across(10) {
            if (back != null) IconBtn("chevronLeft", "go back", size = 46, drawn = 20, ink = tone.ink, act = back)
            if (art != null) Art(art, 32)
            Down(0, Modifier.weight(1f)) { T(title, F.Show, if (side) 22 else 20, tall = 1.15f, head = true); if (sub != null) T(sub, F.Hand, 15.5, C.said, tall = 1.2f) }
            if (acts != null) Across(8) { acts() }
        }
    }
    val ink = C.ink
    if (side) {
        Box(Modifier.fillMaxWidth().background(tone.bg).padding(if (mode == Mode.Low) PaddingValues(14.dp, 7.dp) else PaddingValues(20.dp, 12.dp))) { row() }
        Box(Modifier.fillMaxWidth().height(2.5.dp).background(ink))
    } else {
        val round = RoundedCornerShape(0.dp, 0.dp, 26.dp, 26.dp)
        Box(Modifier.zIndex(1f).padding(bottom = 6.dp).hangs(26.dp).clip(round).background(tone.bg).foot(ink, 26.dp).padding(14.dp, r.top + 10.dp, 14.dp, 14.dp)) { row() }
    }
}
/** The shadow of something that hangs from the top of the screen. */
private fun Modifier.hangs(r: Dp) = background(C.shade, RoundedCornerShape(0.dp, 0.dp, r, r)).padding(bottom = 5.dp)
/** An outline without a line along the top, where the screen ends. */
private fun Modifier.foot(ink: Color, r: Dp) = drawBehind { val w = 2.5.dp.toPx(); val k = CornerRadius(r.toPx() - w / 2); drawRoundRect(ink, Offset(w / 2, -60.dp.toPx()), Size(size.width - w, size.height + 60.dp.toPx() - w / 2), k, Stroke(w)) }
/** A page of its own: a sheet of paper on the wall where there is a side bar, the whole window where there is none. */
@Composable fun Ui.Screen(key: String, paper: Color, head: @Composable () -> Unit, measure: Int = 0, body: @Composable () -> Unit) = Sheeted(paper, head) {
    val r = LocalRoom.current
    val pad = if (side) if (mode == Mode.Low) PaddingValues(16.dp, 14.dp, 16.dp, 20.dp + r.foot) else PaddingValues(22.dp, 20.dp, 22.dp, 28.dp) else PaddingValues(16.dp, 14.dp, 18.dp, if (page.name in ALONE) 28.dp + r.foot else r.clear)
    Scroll(key, pad, if (side) Modifier else Modifier.imePadding()) { Box(Modifier.fillMaxWidth(), Alignment.TopCenter) { Box(if (measure > 0) Modifier.widthIn(max = measure.dp) else Modifier) { body() } } }
}
@Composable fun Ui.Sheeted(paper: Color, head: @Composable () -> Unit, below: @Composable () -> Unit) {
    if (!side) { Column(Modifier.fillMaxSize().background(paper)) { head(); below() }; return }
    // With a floor in the room the page stands behind it. Without one it hangs clear of the edge.
    val r = LocalRoom.current
    val low = mode == Mode.Low
    val k = if (low) 22.dp else 30.dp
    val shape = if (floored) RoundedCornerShape(k, k, 0.dp, 0.dp) else RoundedCornerShape(k)
    Box(Modifier.fillMaxSize().padding(if (low) PaddingValues(2.dp, r.top + 8.dp, 14.dp, maxOf(10.dp, r.foot)) else PaddingValues(4.dp, r.top + 10.dp, 22.dp, if (floored) 0.dp else maxOf(20.dp, r.foot)))) {
        Box(Modifier.matchParentSize().graphicsLayer { translationX = byCard.x.dp.toPx(); translationY = byCard.y.dp.toPx() }.background(C.shade, shape))
        Column(Modifier.fillMaxSize().clip(shape).background(paper)) { head(); below() }
        Box(Modifier.fillMaxSize().border(2.5.dp, C.ink, shape))
    }
}
/** Two or three columns that share the width. */
@Composable fun Beside(gap: Int, most: Int, vararg all: Pair<Float, @Composable () -> Unit>) = Row(Modifier.widthIn(max = most.dp).fillMaxWidth(), Arrangement.spacedBy(gap.dp)) { for ((part, el) in all) Box(Modifier.weight(part)) { el() } }

// ------------------------------------------------------------ getting around
private val TABART = mapOf("home" to "today", "calendar" to "calendar", "goals" to "goals", "cycle" to "cycle", "budget" to "budget", "notes" to "notes", "more" to "apples")
private fun called(tab: String) = if (tab == "home") "today" else tab
val Ui.addTo get() = if (here.name == "day") here.param ?: today else if (page.name == "home" || here.name == "calendar") selected ?: today else today

/** A word or two on how each page stands, beside its name. Silent where there is nothing to say. */
fun Ui.stands(tab: String): String? = when (tab) {
    "home" -> { val l = Rules.on(D.tasks, today); val go = l.count(Rules::open); if (go > 0) "$go to go" else if (l.isNotEmpty()) "all done" else null }
    "goals" -> D.goals.filter { !it.archived }.let { g -> if (g.isEmpty()) null else "${g.count { (it.log[today] ?: 0.0) > 0 }} of ${g.size}" }
    "cycle" -> Rules.cycle(D.periods, S.cycleLength, today).let { c -> if (c.ongoing != null) "day ${c.dayOfCycle}" else c.daysUntilNext?.takeIf { it > 0 }?.let { "in ${many(it, "day")}" } }
    "budget" -> if (D.budget.amount <= 0) null else { val r = Rules.range(D.budget.scope, today, S.weekStart); val left = round(Rules.perDay(D.budget, today) * r.days - Rules.spentIn(D.spends, r)); "${Rules.money(kotlin.math.abs(left), S.currency)} ${if (left < 0) "over" else "left"}" }
    else -> if (D.lists.isNotEmpty()) "${D.lists.size}" else null
}

@Composable private fun Ui.SideBar() {
    val r = LocalRoom.current
    val slim = mode == Mode.Low
    val at = if (here.name == "search" || here.name == "settings") here.name else tab
    val chip = timing()
    val room = r.h - if (floored) r.floor else 0.dp
    val pair = labels && r.h < 780.dp
    val each = if (pair) ((r.h.value - 418 - if (chip == null) 0 else 62) / 6).coerceIn(42f, 48f).dp else if (labels) ((r.h.value - 370 - if (chip == null) 0 else 62) / 7).coerceIn(42f, 50f).dp else if (slim) 44.dp else 64.dp
    val item: @Composable (String, String, String, () -> Unit, String?) -> Unit = { key, slot, label, go, says ->
        val on = at == key
        val round = if (labels) 17 else if (slim) 15 else 20
        val face = Modifier.tap(label, chosen = on, quiet = !on, radius = round, act = go).height(each).then(if (labels) Modifier.fillMaxWidth() else Modifier.width(if (slim) 48.dp else 72.dp)).then(if (on) Modifier.sticker(C.card, round, 2.5, lift, C.ink) else Modifier)
        val half = pair && (key == "search" || key == "settings")
        if (labels) Across(if (half) 6 else 11, face.padding(horizontal = if (half) 6.dp else 12.dp)) { Art(slot, 32, deep = 0f); T(label, F.Soft, if (half) 14.5 else 16, m = Modifier.weight(1f)); if (says != null) T(says, F.Hand, 15, C.said, Modifier.widthIn(max = 96.dp)) }
        else Column(face, Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { Art(slot, if (slim) 28 else 32, deep = 0f); if (!slim) T(label, F.Soft, 12.5, tall = 1.1f, snug = true) }
    }
    Column(Modifier.padding(start = r.left).width(sideWide).height(room)) {
        val cafe = labels && S.artworkEnabled
        Column(Modifier.heightIn(max = room - if (cafe && chip == null) 120.dp else 0.dp).verticalScroll(scroll("side")).padding(if (labels) PaddingValues(22.dp, r.top + 14.dp, 18.dp, 6.dp) else PaddingValues(10.dp, r.top + if (slim) 6.dp else 10.dp, 8.dp, 14.dp)), Arrangement.spacedBy(if (labels) 5.dp else if (slim) 3.dp else 6.dp), if (labels) Alignment.Start else Alignment.CenterHorizontally) {
            if (labels) Across(4, Modifier.height(56.dp).padding(bottom = 4.dp)) { Box(Modifier.weight(1f)) { Box(Modifier.offset(x = (-8).dp).tap("AppleDHD, go to today", quiet = true, radius = 14) { toToday(); select("home") }.heightIn(44.dp).padding(horizontal = 8.dp), Alignment.CenterStart) { T("AppleDHD", F.Show, 25, tall = 1.1f) } }; if (S.streak) Flame(); Quiet("chevronLeft", "fold the side bar", Modifier.offset(x = 10.dp)) { store.set { copy(slimSide = true) } } }
            else if (roomy) Quiet("chevronRight", "open the side bar") { store.set { copy(slimSide = false) } }
            AddButton(slim, (r.h.value - 640).coerceIn(52f, 62f).dp)
            Column(Modifier.mark(this@SideBar, "tabs"), Arrangement.spacedBy(if (labels) 5.dp else if (slim) 3.dp else 6.dp)) { for (t in shownTabs) item(t, TABART.getValue(t), called(t), { select(t) }, stands(t)) }
            Dotted(0.45f, Modifier.padding(horizontal = 8.dp, vertical = 5.dp).then(if (labels) Modifier else Modifier.width(if (slim) 32.dp else 56.dp)))
            val find = @Composable { item("search", "search", "search", { go("search") }, null) }
            val set = @Composable { Box(Modifier.mark(this@SideBar, "settings")) { item("settings", "settings", "settings", { if (here.name != "settings") go("settings") }, null) } }
            // In a low window these two share a line, and the café keeps its full size.
            if (pair) Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { Box(Modifier.weight(1f)) { find() }; Box(Modifier.weight(1f)) { set() } } else { find(); set() }
            if (chip != null) Box(Modifier.padding(top = 8.dp)) { TimerChip(chip) }
        }
        // As big as the room left under the menu, and never so small that it stops being a café.
        if (cafe) BoxWithConstraints(Modifier.fillMaxWidth().weight(1f), Alignment.BottomCenter) { if (maxHeight > 90.dp) Cafe(minOf(172.dp, maxHeight)) }
    }
}
@Composable private fun Plus(size: Int, drawn: Int, line: Number, m: Modifier) = Box(m.size(size.dp).sticker(C.red, size / 2, line, ink = C.ink), Alignment.Center) { Sign("plus", drawn, C.onRed, weight = 3.4f) }
@Composable private fun Ui.AddButton(slim: Boolean, tall: Dp) {
    val m = Modifier.mark(this, "add")
    if (labels) { Across(10, m.padding(bottom = 8.dp).tap("add a task", radius = 22) { editTask(null, addTo) }.fillMaxWidth().height(tall).sticker(C.red, 22, 2.5, byCard, C.ink).padding(7.dp, 0.dp, 12.dp, 0.dp)) { Art("logo", minOf(46f, tall.value - 6), dx = 2); T("add a task", F.Show, 17, C.onRed) }; return }
    val size = if (slim) 46 else 68
    Box(m.padding(bottom = if (slim) 4.dp else 10.dp).tap("add a task", radius = size / 2) { editTask(null, addTo) }.size(size.dp)) { Art("logo", size, dx = 3, dy = 4); Plus(if (slim) 20 else 26, if (slim) 11 else 14, if (slim) 2.5 else 3, Modifier.align(Alignment.BottomEnd).offset(4.dp, 2.dp)) }
}
@Composable private fun Ui.TabBar(m: Modifier) {
    val r = LocalRoom.current
    Box(m.padding(start = 10.dp + r.left, end = 12.dp + r.right, bottom = r.under).widthIn(max = 620.dp).fillMaxWidth(), Alignment.BottomCenter) {
        Row(Modifier.mark(this@TabBar, "tabs").fillMaxWidth().height(70.dp).sticker(C.paper, 27, 2.5, byCard, C.ink).pointerInput(Unit) { detectTapGestures { } }.padding(5.dp, 0.dp, 3.dp, 0.dp), Arrangement.spacedBy(1.dp), Alignment.CenterVertically) {
            for (t in shownTabs) {
                val on = tab == t
                Column(Modifier.tap(called(t), chosen = on, radius = 19) { select(t) }.weight(1f).height(58.dp).clip(RoundedCornerShape(19.dp)).background(if (on) C.redSoft else Color.Transparent), Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { Art(TABART.getValue(t), 30, deep = 0f); T(called(t), if (on) F.Show else F.Soft, 12, if (on) C.redInk else C.said, tall = 1.1f, snug = true) }
            }
            Spacer(Modifier.width(76.dp))
        }
        Box(Modifier.align(Alignment.BottomEnd).padding(end = 5.dp, bottom = 20.dp).mark(this@TabBar, "add").tap("add a task", radius = 36) { editTask(null, addTo) }.size(72.dp)) { Art("logo", 72, dx = 0, dy = 3); Plus(28, 15, 2.5, Modifier.align(Alignment.BottomEnd).offset(3.dp, 1.dp)) }
    }
}

// ------------------------------------------------------------ what opens on top
@Composable private fun Ui.Opened(s: Sheet, top: Boolean) {
    val r = LocalRoom.current
    val a = remember { Animatable(0f) }
    val foot = !side && !s.small
    LaunchedEffect(s.leaving) { if (s.leaving) { a.animateTo(0f, tween(130)); sheets.remove(s); s.gone() } else a.animateTo(1f, tween(240, easing = ease)) }
    Box(Modifier.fillMaxSize().then(if (top) Modifier else Modifier.clearAndSetSemantics { })) {
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = a.value }.background(C.on.veil.copy(alpha = C.on.veiled + 0.1f)).pointerInput(s) { detectTapGestures { s.leaving = true } })
        Box(Modifier.fillMaxSize().imePadding().padding(PaddingValues(8.dp + r.left, r.top + 10.dp, 13.dp + r.right, if (foot) maxOf(16.dp, r.foot + 6.dp) else maxOf(20.dp, r.foot + 6.dp))), if (foot) Alignment.BottomCenter else if (s.high) Alignment.TopCenter else Alignment.Center) {
            Column(Modifier.graphicsLayer { alpha = a.value; translationY = (1 - a.value) * (if (foot) 60 else 14).dp.toPx() }.then(if (s.high && !foot) Modifier.padding(top = minOf(r.h * 0.07f, 70.dp)) else Modifier).widthIn(max = if (foot) 560.dp else s.width.dp).fillMaxWidth().semantics { paneTitle = s.title }.pointerInput(Unit) { detectTapGestures { } }.sticker(C.card, 30, 2.5, Offset(5f, 7f), C.ink)) {
                val wide = if (side && !s.small) 22.dp else 17.dp
                Down(14, Modifier.weight(1f, false).verticalScroll(rememberScrollState()).padding(wide, if (foot || s.small) 15.dp else 18.dp, wide, if (s.foot == null) 18.dp else 16.dp)) {
                    Across(10) { if (s.art != null) Art(s.art, 32); T(s.title, F.Show, 20, s.ink ?: C.title, Modifier.weight(1f), wrap = true, tall = 1.15f, head = true); IconBtn("close", "close", drawn = 16, bg = C.sunk) { s.leaving = true } }
                    s.body(this, s)
                }
                if (s.foot != null) { Box(Modifier.fillMaxWidth().padding(horizontal = 2.5.dp).height(2.dp).background(C.hair)); Across(10, Modifier.padding(wide, 11.dp, wide, 17.dp)) { s.foot.invoke(this, s) } }
            }
        }
    }
}
fun Ui.close(name: String) { sheets.firstOrNull { it.name == name }?.leaving = true }

/** What is being carried, under the finger, on its way to another day. */
@Composable private fun Ui.Carried() {
    val c = carry ?: return
    val t = c.task
    Box(Modifier.graphicsLayer { translationX = c.at.x - 40.dp.toPx(); translationY = c.at.y - 58.dp.toPx(); rotationZ = -2f }.widthIn(max = 230.dp).sticker(catOf(t.cat).soft, 14, 2.5, byCard, C.ink).padding(12.dp, 9.dp)) { T(t.title, F.Strong, 14.5, C.word) }
}

// ------------------------------------------------------------ one message at a time, the most pressing first
@Composable private fun Ui.Said(m: Modifier) {
    val r = LocalRoom.current
    class Now(val text: String, val act: String?, val run: () -> Unit, val close: () -> Unit)
    val last = store.last
    val n = notice
    val s = if (last != null) Now(last.label, "undo", { store.takeBack() }, { store.settled() })
        else if (store.problem == "broken") Now("your saved planner could not be read, so this one is empty. the old copy is kept, and restoring a backup brings yours back.", "restore", { store.known(); go("settings") }, { store.known() })
        else if (store.problem == "spare") Now("your planner could not be read, so this is the copy from the day it was last fine.", null, {}, { store.known() })
        else if (store.problem == "unsaved") Now("your last change could not be saved. the phone may be full.", "try again", { store.quiet { copy() }; store.flush() }, { store.known() })
        else if (n != null) Now(n.text, n.act, { notice = null; n.run?.invoke() }, { notice = null }) else return
    key(s.text) {
        Across(10, m.imePadding().padding(start = 16.dp + r.left, end = 20.dp + r.right, bottom = if (side) (if (floored) r.floor else r.foot + 8.dp) + 14.dp else if (page.name in ALONE || sheets.isNotEmpty()) r.foot + 16.dp else r.under + 100.dp).enter(14.dp, 220).widthIn(max = 520.dp).semantics { liveRegion = LiveRegionMode.Polite }.sticker(C.card, 20, 2, Offset(4f, 5f)).pointerInput(Unit) { detectTapGestures { } }.padding(14.dp, 9.dp, 10.dp, 9.dp)) {
            T(s.text, F.Strong, 14, C.title, Modifier.weight(1f, false), wrap = true, tall = 1.35f)
            if (s.act != null) ChipBtn(s.act, Green.soft, Green.ink, size = 14, icon = if (s.act == "undo") "undo" else null, f = F.Show, act = s.run)
            IconBtn("close", "dismiss", drawn = 15, bg = C.sunk, act = s.close)
        }
    }
}
