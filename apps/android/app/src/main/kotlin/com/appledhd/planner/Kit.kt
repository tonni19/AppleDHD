package com.appledhd.planner

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Paper, ink and stickers: the pieces every screen is put together from.

/** The faces: Fredoka to show, in two weights; Patrick Hand for what is said in passing; Nunito for what is read. */
enum class F(res: Int) { Show(R.font.show), Soft(R.font.soft), Hand(R.font.hand), Text(R.font.text), Strong(R.font.strong); val family = FontFamily(Font(res)) }

private val middle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)
fun style(f: F, size: Float, color: Color, tall: Float = 1.25f, align: TextAlign = TextAlign.Unspecified, struck: Boolean = false) =
    TextStyle(color = color, fontSize = size.sp, lineHeight = (size * tall).sp, fontFamily = f.family, textAlign = align, textDecoration = if (struck) TextDecoration.LineThrough else null, lineHeightStyle = middle)

/** Letters grow with the size a person has set on the phone. [snug] ones stand where there is no more room, and stop growing at [SNUG]. */
private const val SNUG = 1.15f
@Composable fun T(text: String, f: F, size: Number, color: Color = C.title, m: Modifier = Modifier, wrap: Boolean = false, lines: Int = 1, tall: Float = 1.25f, align: TextAlign = TextAlign.Unspecified, struck: Boolean = false, head: Boolean = false, snug: Boolean = false) =
    BasicText(text, if (head) m.semantics { heading() } else m, style(f, if (snug) size.toFloat() * minOf(1f, SNUG / LocalDensity.current.fontScale) else size.toFloat(), color, tall, align, struck), overflow = TextOverflow.Ellipsis, maxLines = if (wrap) Int.MAX_VALUE else lines)
/** What is said in passing, in the handwriting. */
@Composable fun Aside(text: String, size: Number = 15.5, color: Color = C.said, m: Modifier = Modifier, wrap: Boolean = false, align: TextAlign = TextAlign.Unspecified) = T(text, F.Hand, size, color, m, wrap, align = align)
@Composable fun Hint(text: String, color: Color = C.said, m: Modifier = Modifier) = Aside(text, color = color, m = m, wrap = true)

// ------------------------------------------------------------ arranging
@Composable fun Across(gap: Number = 0, m: Modifier = Modifier, up: Alignment.Vertical = Alignment.CenterVertically, all: @Composable RowScope.() -> Unit) = Row(m, Arrangement.spacedBy(gap.toFloat().dp), up, all)
@Composable fun Down(gap: Number = 0, m: Modifier = Modifier, side: Alignment.Horizontal = Alignment.Start, all: @Composable ColumnScope.() -> Unit) = Column(m, Arrangement.spacedBy(gap.toFloat().dp), side, all)
@Composable fun Flow(gap: Number, m: Modifier = Modifier, centre: Boolean = false, all: @Composable FlowRowScope.() -> Unit) =
    FlowRow(m, Arrangement.spacedBy(gap.toFloat().dp, if (centre) Alignment.CenterHorizontally else Alignment.Start), Arrangement.spacedBy(gap.toFloat().dp), Alignment.CenterVertically, content = all)
/** Cards of one width in as many columns as fit. Each keeps its own height. */
@Composable fun <X> Tiles(all: List<X>, least: Int, gap: Int, key: (X) -> Any, one: @Composable (Int, X) -> Unit) = BoxWithConstraints(Modifier.fillMaxWidth()) {
    val n = maxOf(1, ((maxWidth.value + gap) / (least + gap)).toInt())
    Down(gap) { for ((r, row) in all.chunked(n).withIndex()) Across(gap, Modifier.fillMaxWidth(), Alignment.Top) { for ((i, x) in row.withIndex()) Box(Modifier.weight(1f)) { key(key(x)) { one(r * n + i, x) } }; repeat(n - row.size) { Spacer(Modifier.weight(1f)) } } }
}

// ------------------------------------------------------------ drawings
private val drawn = setOf("logo", "calendar", "today", "upcoming", "goals", "cycle", "budget", "notes", "settings", "search")
private val pictures = HashMap<Pair<String, Int>, ImageBitmap>()
private val shapes = mapOf(
    "logo" to R.drawable.art_logo, "calendar" to R.drawable.art_calendar, "today" to R.drawable.art_today, "upcoming" to R.drawable.art_upcoming, "goals" to R.drawable.art_goals, "cycle" to R.drawable.art_cycle, "budget" to R.drawable.art_budget, "notes" to R.drawable.art_notes,
    "settings" to R.drawable.art_settings, "search" to R.drawable.art_search, "logo-shadow" to R.drawable.art_logo_shadow, "calendar-shadow" to R.drawable.art_calendar_shadow, "today-shadow" to R.drawable.art_today_shadow, "upcoming-shadow" to R.drawable.art_upcoming_shadow,
    "goals-shadow" to R.drawable.art_goals_shadow, "cycle-shadow" to R.drawable.art_cycle_shadow, "budget-shadow" to R.drawable.art_budget_shadow, "notes-shadow" to R.drawable.art_notes_shadow, "settings-shadow" to R.drawable.art_settings_shadow, "search-shadow" to R.drawable.art_search_shadow,
    "flame" to R.drawable.art_flame, "flame-low" to R.drawable.art_flame_low, "flame-out" to R.drawable.art_flame_out, "moon" to R.drawable.art_moon, "apples" to R.drawable.art_apples, "bell" to R.drawable.art_bell, "cafe" to R.drawable.art_cafe,
    "taka" to R.drawable.art_taka, "rupee" to R.drawable.art_rupee, "dollar" to R.drawable.art_dollar, "euro" to R.drawable.art_euro, "pound" to R.drawable.art_pound, "yen" to R.drawable.art_yen, "naira" to R.drawable.art_naira, "rs" to R.drawable.art_rs,
)
/** Made at the size it is shown at, halving on the way: shrinking the full picture in one go while drawing leaves the line jagged. */
fun picture(context: Context, name: String, tall: Int): ImageBitmap = pictures.getOrPut(name to tall) {
    var b = BitmapFactory.decodeResource(context.resources, shapes.getValue(name), BitmapFactory.Options().apply { inScaled = false })
    while (b.height >= tall * 2) b = Bitmap.createScaledBitmap(b, b.width / 2, b.height / 2, true)
    if (b.height > tall) b = Bitmap.createScaledBitmap(b, maxOf(1, b.width * tall / b.height), tall, true)
    b.asImageBitmap()
}
@Composable fun Picture(name: String, tall: Dp, m: Modifier = Modifier) {
    val px = with(LocalDensity.current) { tall.roundToPx() }
    val context = LocalContext.current
    Image(remember(name, px) { picture(context, name, maxOf(1, px)) }, null, m, contentScale = ContentScale.Fit)
}
/** One of the drawings, with the hard shadow of its own outline. */
@Composable fun Art(slot: String, size: Number, m: Modifier = Modifier, dx: Number = 1, dy: Number = 2, deep: Float = 0.16f) = Box(m.size(size.toFloat().dp)) {
    if (deep > 0 && slot in drawn) Picture("$slot-shadow", size.toFloat().dp, Modifier.fillMaxSize().graphicsLayer { translationX = dx.toFloat().dp.toPx(); translationY = dy.toFloat().dp.toPx(); alpha = deep })
    Picture(slot, size.toFloat().dp, Modifier.fillMaxSize())
}
private val outlines = HashMap<String, Pair<Path, Path?>>()
private fun path(d: String) = PathParser().parsePathString(d).toPath()
private fun outline(name: String) = outlines.getOrPut(name) { val all = ICONS.getValue(name); path(all[0]) to all.getOrNull(1)?.let(::path) }
/** A sign in one colour: the brush line, and a wash of the same colour inside the ones that have an inside. Weight is on a 24 grid, and the brush itself is 2.5. */
@Composable fun Sign(name: String, size: Number, color: Color = C.ink, m: Modifier = Modifier, weight: Float = 2.5f) = Canvas(m.size(size.toFloat().dp)) {
    val (line, inside) = outline(name)
    scale(this.size.width / 240f, Offset.Zero) { if (inside != null) drawPath(inside, color, 0.16f); drawPath(line, color); if (weight > 2.5f) drawPath(line, color, style = Stroke((weight - 2.5f) * 10, join = StrokeJoin.Round)) }
}
@Composable fun Dot(size: Number, color: Color, m: Modifier = Modifier, line: Number = 0, ink: Color = C.ink) = Box(m.size(size.toFloat().dp).clip(RoundedCornerShape(50)).background(color).then(if (line.toFloat() > 0) Modifier.border(line.toFloat().dp, ink, RoundedCornerShape(50)) else Modifier))

// ------------------------------------------------------------ stickers
/** How far a hard shadow falls. Only the part that shows is drawn, so a see-through card has none of it behind it. */
val byCard = Offset(3f, 4f)
val lift = Offset(0f, 2f)
fun Modifier.falls(by: Offset, radius: Dp, color: Color) = drawBehind { hard(by, radius.toPx(), color) }
private fun DrawScope.hard(by: Offset, r: Float, color: Color) {
    val round = CornerRadius(minOf(r, size.minDimension / 2))
    clipPath(Path().apply { addRoundRect(RoundRect(0f, 0f, size.width, size.height, round)) }, ClipOp.Difference) { drawRoundRect(color, Offset(by.x.dp.toPx(), by.y.dp.toPx()), size, round) }
}
fun Modifier.sticker(bg: Color, radius: Number, line: Number = 2, hard: Offset? = null, ink: Color = C.edge, see: Float = 1f): Modifier {
    val shape = RoundedCornerShape(radius.toFloat().dp)
    return (if (hard != null) falls(hard, radius.toFloat().dp, C.shade) else this).clip(shape).background(bg.copy(alpha = bg.alpha * see)).then(if (line.toFloat() > 0) Modifier.border(line.toFloat().dp, ink, shape) else Modifier)
}
/** Something to press, with the line that belongs to its colour and a little lift. */
fun Modifier.pad(bg: Color, radius: Number, lifted: Boolean = true) = pressed(bg).let { (w, ink) -> sticker(bg, radius, w, if (lifted) lift else null, ink) }
fun Modifier.dashed(radius: Number, color: Color = C.ink, deep: Float = 0.5f, line: Float = 3f, bg: Color = Color.Transparent) = clip(RoundedCornerShape(radius.toFloat().dp)).background(bg).drawBehind {
    val w = line.dp.toPx(); drawRoundRect(color.copy(alpha = deep), Offset(w / 2, w / 2), Size(size.width - w, size.height - w), CornerRadius(radius.toFloat().dp.toPx() - w / 2), Stroke(w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(w * 2.4f, w * 1.8f))))
}
@Composable fun Dotted(deep: Float = 0.5f, m: Modifier = Modifier) { val ink = C.ink.copy(alpha = deep); Canvas(m.fillMaxWidth().height(2.dp)) { val w = 2.dp.toPx(); drawLine(ink, Offset(0f, w / 2), Offset(size.width, w / 2), w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(w * 2, w * 1.6f))) } }

/** A card on the wall: the drawn outline, and as much of the wall showing through as was asked for. */
@Composable fun Stand(m: Modifier = Modifier, bg: Color = C.card, pad: PaddingValues = PaddingValues(14.dp, 12.dp), see: Float = LocalSee.current, inside: @Composable () -> Unit) = Box(m.fillMaxWidth().sticker(bg, 30, 2.5, byCard, C.ink, see).padding(pad)) { inside() }
val LocalSee = staticCompositionLocalOf { 1f }
/** A row or a panel inside a card. */
@Composable fun Lay(m: Modifier = Modifier, bg: Color = C.paper, radius: Int = 18, pad: PaddingValues = PaddingValues(12.dp, 9.dp), lifted: Boolean = true, inside: @Composable () -> Unit) = Box(m.fillMaxWidth().sticker(bg, radius, 2, if (lifted) lift else null).padding(pad)) { inside() }

// ------------------------------------------------------------ pressing
/** Everything that can be pressed: named for those who cannot see it, a little smaller under the finger, ringed when a keyboard is on it. */
@Composable fun Modifier.tap(name: String?, on: Boolean = true, chosen: Boolean? = null, quiet: Boolean = false, still: Boolean = false, radius: Number = 16, says: String? = null, act: () -> Unit): Modifier {
    val src = remember { MutableInteractionSource() }
    val down by src.collectIsPressedAsState()
    val focus by src.collectIsFocusedAsState()
    val k by animateFloatAsState(if (down && !quiet && !still) 0.965f else 1f, label = "press")
    val ink = C.ink
    val red = C.red
    return graphicsLayer { scaleX = k; scaleY = k; alpha = if (on) 1f else 0.45f }
        .drawWithContent {
            val r = CornerRadius(minOf(radius.toFloat().dp.toPx(), size.minDimension / 2))
            if (down && quiet) drawRoundRect(ink, alpha = 0.09f, cornerRadius = r)
            drawContent()
            if (focus) drawRoundRect(red, style = Stroke(3.dp.toPx()), cornerRadius = r)
        }
        .clickable(src, null, on, role = Role.Button, onClick = act)
        .semantics(true) { if (name != null) contentDescription = name; if (chosen != null) selected = chosen; if (says != null) stateDescription = says; if (!on) disabled() }
}
@Composable fun IconBtn(icon: String, name: String, m: Modifier = Modifier, size: Int = 42, drawn: Int = 17, bg: Color = C.paper, ink: Color = C.said, radius: Int = (size / 2.6).toInt(), on: Boolean = true, act: () -> Unit) =
    Box(m.tap(name, on, radius = radius, act = act).size(size.dp).pad(bg, radius), Alignment.Center) { Sign(icon, drawn, ink, weight = 2.6f) }
/** A button that is just a drawing, with no box behind it. */
@Composable fun ArtBtn(slot: String, name: String, size: Int = 42, act: () -> Unit) = Box(Modifier.tap(name, radius = 14, act = act).size((size + 6).dp), Alignment.Center) { Art(slot, size, dx = 0) }
@Composable fun Quiet(icon: String, name: String, m: Modifier = Modifier, drawn: Int = 18, size: Int = 42, ink: Color = C.said, on: Boolean = true, act: () -> Unit) = Box(m.tap(name, on, quiet = true, radius = 14, act = act).size(size.dp), Alignment.Center) { Sign(icon, drawn, ink) }
/** Only the drawing, no box: as a red button on every row it would be the loudest thing on the page. */
@Composable fun Bin(name: String, m: Modifier = Modifier, act: () -> Unit) = Quiet("trash", name, m.offset(x = 6.dp), act = act)
@Composable fun Link(text: String, icon: String? = null, m: Modifier = Modifier, ink: Color = C.said, after: Boolean = false, act: () -> Unit) = Across(7, m.tap(null, quiet = true, act = act).heightIn(42.dp).padding(horizontal = 10.dp)) {
    if (icon != null && !after) Sign(icon, 15, ink, weight = 2.8f)
    T(text, F.Soft, 14.5, ink)
    if (icon != null && after) Sign(icon, 15, ink, weight = 2.8f)
}
@Composable fun Chip(text: String, bg: Color, ink: Color, size: Number = 11.5, icon: String? = null, m: Modifier = Modifier) = Across(5, m.sticker(bg, 14, 2).padding(9.dp, 3.dp, 9.dp, 3.5.dp)) { if (icon != null) Sign(icon, 12, ink, weight = 3f); T(text, F.Strong, size, ink) }
@Composable fun ChipBtn(text: String, bg: Color, ink: Color, m: Modifier = Modifier, tall: Int = 42, size: Number = 13.5, icon: String? = null, name: String? = null, f: F = F.Strong, lifted: Boolean = false, chosen: Boolean? = null, tight: Boolean = false, on: Boolean = true, act: () -> Unit) =
    Row(m.tap(name, on, chosen, radius = 15, act = act).heightIn(tall.dp).pad(bg, 15, lifted).padding(horizontal = if (tight) 6.dp else 13.dp), Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { if (icon != null) Sign(icon, size, ink, weight = 2.8f); T(text, f, size, ink, snug = tight) }
/** One of a few to choose from: in the strong colour's own tint when it is the one. */
@Composable fun Pill(text: String, on: Boolean, m: Modifier = Modifier, tall: Int = 42, size: Number = 13.5, name: String? = null, tight: Boolean = false, bg: Color = C.redSoft, ink: Color = C.redInk, act: () -> Unit) = ChipBtn(text, if (on) bg else C.paper, if (on) ink else C.said, m, tall, size, name = name, chosen = on, tight = tight, act = act)
/** The large ones at the foot of a form, and any other button with words on it. In the strong colour it is the thing to do next, and only then has the drawn outline. */
@Composable fun Big(text: String, bg: Color, ink: Color, m: Modifier = Modifier, tall: Int = 56, size: Number = 17, icon: String? = null, radius: Int = 18, name: String? = null, on: Boolean = true, chosen: Boolean? = null, snug: Boolean = false, act: () -> Unit) =
    Row(m.tap(name, on, chosen, radius = radius, act = act).heightIn(tall.dp).pad(bg, radius).padding(horizontal = 8.dp), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { if (icon != null) Sign(icon, size, ink, weight = 2.8f); T(text, F.Show, size, ink, snug = snug) }
@Composable fun First(text: String, m: Modifier = Modifier, tall: Int = 56, size: Number = 17, icon: String? = null, on: Boolean = true, act: () -> Unit) = Big(text, C.red, C.onRed, m, tall, size, icon, on = on, act = act)
@Composable fun Cancel(text: String, m: Modifier = Modifier.width(112.dp), on: Boolean = true, act: () -> Unit) = Big(text, C.sunk, C.said, m, 56, 16, on = on, act = act)
@Composable fun Footer(text: String, icon: String, ink: Color = C.said, m: Modifier = Modifier, act: () -> Unit) = Row(m.fillMaxWidth().tap(null, radius = 18, act = act).heightIn(52.dp).dashed(18), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { Sign(icon, 17, ink, weight = 3f); T(text, F.Show, 15, ink) }
/** A ring in the colour of what it ticks off, filled with it when that is done. The finger gets more room than the eye. */
@Composable fun Tick(on: Boolean, name: String, c: Cat, m: Modifier = Modifier, size: Int = 34, radius: Int = size / 2, line: Number = 3, act: () -> Unit) {
    val reach = maxOf(size + 8, 44)
    Box(m.layoutAs(size).tap(name, radius = reach / 2, says = if (on) "done" else "not done", act = act).size(reach.dp), Alignment.Center) {
        val shape = RoundedCornerShape(radius.dp)
        Box(Modifier.size(size.dp).clip(shape).background(if (on) c.color else c.soft).border(line.toFloat().dp, c.color, shape), Alignment.Center) { if (on) Sign("check", size * 0.45, c.onSolid, weight = 3.4f) }
    }
}
/** Takes this much room in a row, and may be pressed a little outside it. */
fun Modifier.layoutAs(size: Int) = layout { it, _ -> val p = it.measure(Constraints()); val s = size.dp.roundToPx(); layout(s, s) { p.place((s - p.width) / 2, (s - p.height) / 2) } }
@Composable fun Switch(on: Boolean, name: String, to: (Boolean) -> Unit) {
    val x by animateDpAsState(if (on) 28.dp else 4.dp, label = "knob")
    Box(Modifier.tap(name, still = true, radius = 17, says = if (on) "on" else "off") { to(!on) }.padding(vertical = 5.dp).size(58.dp, 34.dp).sticker(if (on) Green.color else C.sunk, 17, 2, lift), Alignment.CenterStart) { Box(Modifier.offset(x).size(26.dp).sticker(C.paper, 13), Alignment.Center) { if (on) Sign("check", 12, Green.ink, weight = 3.4f) } }
}
/** Two or three ways to look at the same thing. */
@Composable fun <K> Segments(value: K, vararg all: Triple<K, String, String>, to: (K) -> Unit) = Row(Modifier.height(IntrinsicSize.Min).sticker(C.paper, 15), verticalAlignment = Alignment.CenterVertically) {
    for ((key, word, name) in all) Box(Modifier.tap(name, chosen = key == value, still = true, radius = 13) { to(key) }.heightIn(42.dp).fillMaxHeight().background(if (key == value) C.redSoft else Color.Transparent).padding(horizontal = 13.dp), Alignment.Center) { T(word, F.Soft, 14, if (key == value) C.redInk else C.said, snug = true) }
}
/** A day's number, the same in every calendar: the chosen day is filled, today is ringed, and today when it is the chosen one is filled with the strong colour. */
@Composable fun DayMark(day: Int, chosen: Boolean, today: Boolean, size: Int = 28, letters: Number = 14.5, f: F = F.Strong, ink: Color = C.title) =
    Box(Modifier.heightIn(size.dp).widthIn(size.dp).sticker(if (chosen) if (today) C.red else C.ink else Color.Transparent, size / 2, if (today && !chosen) 2.5 else 0, ink = C.red), Alignment.Center) { T("$day", f, letters, if (chosen) C.onRed else if (today) C.redInk else ink, snug = true, tall = 1.15f, align = TextAlign.Center) }
/** A small square to tick, for steps and lines. */
@Composable fun Square(on: Boolean, size: Int = 22) = Box(Modifier.size(size.dp).sticker(if (on) Green.color else C.paper, size / 3, 2, ink = if (on) pressed(Green.color).second else C.edge), Alignment.Center) { if (on) Sign("check", size * 0.55, Green.onSolid, weight = 3.6f) }

// ------------------------------------------------------------ writing
@Composable fun Field(
    text: String, hint: String, name: String, m: Modifier = Modifier, tall: Int = 54, f: F = F.Strong, size: Number = 16, radius: Int = 18, many: Boolean = false, kind: KeyboardType = KeyboardType.Text, focus: FocusRequester? = null, bad: Boolean = false, align: TextAlign = TextAlign.Unspecified,
    ink: Color = C.word, bg: Color = C.paper, line: Number = 2, capital: Boolean = false, lead: String? = null, away: (() -> Unit)? = null, enter: (() -> Unit)? = null, to: (String) -> Unit,
) {
    val src = remember { MutableInteractionSource() }
    val here by src.collectIsFocusedAsState()
    var was by remember { mutableStateOf(false) }
    LaunchedEffect(here) { if (was && !here) away?.invoke(); was = here }
    CompositionLocalProvider(LocalTextSelectionColors provides TextSelectionColors(C.red, C.red.copy(alpha = 0.3f))) {
        BasicTextField(
            text, to, m.then(if (focus != null) Modifier.focusRequester(focus) else Modifier).semantics { contentDescription = name }, textStyle = style(f, size.toFloat(), ink, if (many) 1.45f else 1.25f, align), singleLine = !many, interactionSource = src, cursorBrush = SolidColor(C.red),
            keyboardOptions = KeyboardOptions(if (capital) KeyboardCapitalization.Sentences else KeyboardCapitalization.None, keyboardType = kind, imeAction = if (many) ImeAction.Default else ImeAction.Done), keyboardActions = KeyboardActions(onDone = { if (enter != null) enter() else defaultKeyboardAction(ImeAction.Done) }),
            decorationBox = { inside ->
                Row(Modifier.heightIn(tall.dp).sticker(bg, radius, line, ink = if (bad) Danger.color else if (here) C.red else C.edge).padding(horizontal = 14.dp, vertical = if (many) 11.dp else 0.dp), Arrangement.spacedBy(10.dp), if (many) Alignment.Top else Alignment.CenterVertically) {
                    if (lead != null) Sign(lead, 19, C.said)
                    Box(Modifier.weight(1f), if (align == TextAlign.Center) Alignment.Center else Alignment.CenterStart) { if (text == "") T(hint, if (f == F.Strong) F.Text else f, size, C.said, wrap = many, tall = if (many) 1.45f else 1.25f, align = align); inside() }
                }
            },
        )
    }
}
@Composable fun Titled(label: String, m: Modifier = Modifier, el: @Composable () -> Unit) = Down(5, m) { T(label, F.Hand, 18, C.said); el() }
@Composable fun Section(text: String, color: Color = C.title, m: Modifier = Modifier) = T(text, F.Show, 17, color, m.padding(top = 2.dp, bottom = 9.dp), head = true)
@Composable fun Empty(title: String, hint: String? = null, art: (@Composable () -> Unit)? = null, act: (@Composable () -> Unit)? = null) = Down(6, Modifier.fillMaxWidth().dashed(22, deep = 0.4f).padding(16.dp, 22.dp), Alignment.CenterHorizontally) {
    art?.invoke(); T(title, F.Hand, 22, C.said, wrap = true, tall = 1.15f, align = TextAlign.Center); if (hint != null) Aside(hint, 16, m = Modifier.widthIn(max = 270.dp), wrap = true, align = TextAlign.Center); if (act != null) Box(Modifier.padding(top = 6.dp)) { act() }
}
/** A bar that fills up. */
@Composable fun Bar(pct: Int, color: Color, tall: Int, m: Modifier = Modifier, bg: Color = C.sunk) = Box(m.fillMaxWidth().height(tall.dp).sticker(bg, tall / 2.0).semantics { contentDescription = "$pct percent" }) { val w by animateFloatAsState(pct / 100f, label = "bar"); Box(Modifier.fillMaxHeight().fillMaxWidth(w).clip(RoundedCornerShape(50)).background(color)) }
fun many(n: Int, one: String, more: String = one + "s") = "$n ${if (n == 1) one else more}"
