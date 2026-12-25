package com.appledhd.planner

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.content.res.ResourcesCompat
import com.appledhd.planner.core.*

// The notepad: a list of notes, a page to write on or tick through, and a board to stick things to. On a wide tablet it lies open like a notebook.

private fun notePaper(n: Note?) = if (n == null) wash(NoteTone) else mix(Tint[n.color % 6], 0.38f, C.paper)

@Composable fun Ui.Notebook(id: String?) {
    val n = D.lists.firstOrNull { it.id == id } ?: if (id == null && noteBeside) D.lists.maxByOrNull { it.updatedAt } else null
    val sub = "lists, boards and quick notes"
    if (!noteBeside && id != null) Screen("note", notePaper(n), { NoteHead(n, ::pop) }) { NoteBody(n) }
    else if (!noteBeside || n == null && id == null) Screen("notes", wash(NoteTone), { Header("notepad", sub, NoteTone, back, "notes") }) { NoteList(null) }
    else Sheeted(wash(NoteTone), { Header("notepad", sub, NoteTone, null, "notes") }) {
        Row(Modifier.fillMaxSize()) {
            Box(Modifier.width(330.dp).fillMaxHeight()) { Scroll("notes-list", PaddingValues(14.dp, 16.dp, 14.dp, 24.dp)) { NoteList(n?.id) } }
            Box(Modifier.width(2.dp).fillMaxHeight().background(C.edge))
            Column(Modifier.weight(1f).fillMaxHeight().background(notePaper(n))) { NoteHead(n, null); key(n?.id) { Scroll("note", PaddingValues(24.dp, 18.dp, 24.dp, 28.dp)) { Box(Modifier.widthIn(max = 860.dp)) { NoteBody(n) } } } }
        }
    }
}
fun Ui.openNote(id: String) { if (noteBeside && here.name == "note") swap("note", id) else if (noteBeside && here.name == "notes") stack = stack.dropLast(1) + Place("note", id) else go("note", id) }
private fun Ui.dropNote(n: Note) { store.act("note deleted") { deleteList(n.id) }; if (here.name == "note" && here.param == n.id) { if (stack.size > 1) pop() else select("notes") } }

@Composable private fun Ui.NoteList(current: String?) = Down(14) {
    val l = D.lists.sortedByDescending { it.updatedAt }
    if (l.isEmpty()) Empty("no notes yet", "lists, rent, resolutions, anything you want to keep in one place.", { Art("notes", 44) })
    Tiles(l, 290, 11, { it.id }) { _, n ->
        val lines = n.text.split('\n').filter { it.isNotBlank() }
        val (total, done) = Lines.progress(n.text, n.checked)
        val says = if (n.kind == "board") noteSays(n) else if (total > 0) "$done of $total ticked" else if (lines.isNotEmpty()) "${many(lines.size, "line")} · ${lines[0]}" else "empty page"
        Lay(Modifier.heightIn(58.dp), if (n.id == current) Gold.soft else C.paper, 20, PaddingValues(13.dp, 6.dp, 11.dp, 7.dp)) { Across(11) {
            Dot(19, Tint[n.color % 6], line = 2.5)
            Column(Modifier.weight(1f).tap("open ${n.title}, $says", chosen = (n.id == current).takeIf { current != null }, quiet = true, radius = 12) { openNote(n.id) }.heightIn(42.dp), Arrangement.Center) { Across(6) { T(n.title, F.Show, 16, m = Modifier.weight(1f, false)); if (S.pinnedNote == n.id) Sign("pin", 12, C.said, weight = 2.8f) }; Aside("$says · ${Days.relative(Days.iso(Days.moment(n.updatedAt)), today)}", 15) }
            if (n.kind == "board") Chip("board", Plum.soft, Plum.ink, 11)
            Bin("delete ${n.title}") { dropNote(n) }
        } }
    }
    Footer("new note", "plus", Gold.ink) { nameNote(null) }
}
@Composable private fun Ui.NoteHead(n: Note?, back: (() -> Unit)?) {
    if (n == null) { Header("note", null, NoteTone, back); return }
    val pinned = S.pinnedNote == n.id
    Header(n.title, if (side) "saves as you type" else null, NoteTone, back) {
        IconBtn(if (pinned) "pinOff" else "pin", if (pinned) "unpin from home" else "pin to home", bg = if (pinned) NoteTone.bg else C.paper, ink = NoteTone.ink) { store.act { togglePinnedNote(n.id) } }
        IconBtn("pencil", "rename ${n.title}", ink = NoteTone.ink) { nameNote(n) }
        if (n.kind == "page") IconBtn("download", "save as a picture", bg = GoalTone.bg, ink = GoalTone.ink) { saveNote(n) }
        IconBtn("trash", "delete ${n.title}", bg = Danger.soft, ink = Danger.ink) { dropNote(n) }
    }
}
@Composable private fun Ui.NoteBody(n: Note?) { if (n == null) Empty("this note is gone", "it may have been deleted") { ChipBtn("back to the notepad", NoteTone.bg, NoteTone.ink) { select("notes") } } else if (n.kind == "board") Stickies(n) else PageOf(n) }

// ------------------------------------------------------------ a page
@Composable private fun Ui.PageOf(n: Note) {
    if (ticking.first != n.id) ticking = n.id to Lines.of(n.text).any { it.item }
    val on = ticking.second
    val (total, done) = Lines.progress(n.text, n.checked)
    Down(13) {
        Across(8) {
            for ((text, icon, tick) in listOf(Triple("write", "pencil", false), Triple("check", "checklist", true))) { val me = on == tick; ChipBtn(text, if (me) Gold.soft else C.paper, if (me) Gold.ink else C.said, size = 14, icon = icon, f = F.Show, lifted = me, chosen = me) { ticking = n.id to tick } }
            Spacer(Modifier.weight(1f))
            if (total > 0) Chip("$done/$total", if (done == total) Green.soft else C.sunk, if (done == total) Green.ink else C.said, 12.5)
        }
        Across(6) { for ((i, c) in Tint.withIndex()) { val me = i == n.color % 6; Box(Modifier.tap("colour ${i + 1}", chosen = me, radius = 21) { store.act { setListColor(n.id, i) } }.size(42.dp), Alignment.Center) { Dot(30, c, line = 3, ink = if (me) C.ink else C.ink.copy(alpha = 0.3f)) } } }
        if (on) Ticks(n) else Field(n.text, "write anything here…\n\nstart a line with - to make it tickable", "contents of ${n.title}", Modifier.fillMaxWidth(), 420, F.Text, 16, 22, many = true) { t -> store.act { val was = lists.first { it.id == n.id }; setListContent(n.id, t, Lines.realign(was.text, t, was.checked)) } }
    }
}

/** Rows that change places: each says where it is, and the dots at its side carry it. */
private class Sorting { val at = HashMap<Int, Rect>(); var from by mutableStateOf<Int?>(null); var to by mutableStateOf<Int?>(null); var finger = Offset.Zero }
private fun Modifier.slot(s: Sorting, i: Int) = onGloballyPositioned { s.at[i] = it.boundsInRoot() }.alpha(if (s.from == i) 0.45f else 1f)
@Composable private fun Grip(s: Sorting, i: Int, what: String, ink: Color, last: Int, put: (Int, Int) -> Unit) {
    val drop by rememberUpdatedState(put)
    Box(Modifier.semantics { contentDescription = "move $what"; customActions = listOfNotNull(if (i > 0) CustomAccessibilityAction("move up") { drop(i, i - 1); true } else null, if (i < last) CustomAccessibilityAction("move down") { drop(i, i + 1); true } else null) }.size(42.dp).pointerInput(i) {
        detectDragGestures(
            onDragStart = { s.from = i; s.to = i; s.finger = s.at[i]?.center ?: Offset.Zero }, onDragEnd = { val to = s.to; s.from = null; s.to = null; if (to != null && to != i) drop(i, to) }, onDragCancel = { s.from = null; s.to = null },
            onDrag = { c, by -> c.consume(); s.finger += by; s.to = s.at.entries.minByOrNull { (_, r) -> (r.center - s.finger).getDistanceSquared() }?.key },
        )
    }, Alignment.Center) { Sign("drag", 16, ink, weight = 3.2f) }
}
@Composable private fun Ui.Ticks(n: Note) = Down(9) {
    val lines = Lines.of(n.text, n.checked)
    val items = lines.filter { it.item }
    val done = items.count { it.checked }
    val s = remember(n.id, n.text) { Sorting() }
    if (items.isEmpty()) Aside("nothing to tick yet. add one below, or start a line with a dash in write mode.", 16.5, wrap = true)
    for (l in lines) if (!l.item) { if (l.raw.isNotBlank()) T(l.raw, F.Hand, 17.5, C.said, Modifier.padding(horizontal = 4.dp), wrap = true, tall = 1.35f) } else key(l.index) {
        val at = items.indexOf(l)
        fun flip() { if (!l.checked) buzz(); store.act { setListContent(n.id, n.text, Lines.toggle(n.checked, l.index)) } }
        Lay(Modifier.slot(s, at).heightIn(52.dp), if (s.to == at && s.from != at) C.lit else if (l.checked) C.sunk else C.paper, 18, PaddingValues(13.dp, 5.dp, 4.dp, 6.dp), !l.checked) { Across(12) {
            Tick(l.checked, l.label.ifEmpty { "item" }, Green, size = 28, radius = 9) { flip() }
            Box(Modifier.weight(1f).tap(null, quiet = true, radius = 10) { flip() }.heightIn(42.dp), Alignment.CenterStart) { T(l.label.ifEmpty { "—" }, F.Text, 15.5, if (l.checked) C.said else C.word, wrap = true, tall = 1.35f, struck = l.checked) }
            Grip(s, at, l.label, C.said, items.lastIndex) { from, to -> val a = items[from].index; val b = items[to].index; store.act { setListContent(n.id, Lines.move(n.text, a, b), Lines.moveTicks(n.checked, a, b)) } }
        } }
    }
    var text by remember { mutableStateOf("") }
    fun add() { if (text.isNotBlank()) { val t = text; text = ""; store.act { setListContent(n.id, Lines.append(n.text, t), n.checked) } } }
    Across(8, Modifier.padding(top = 6.dp)) { Field(text, "add an item", "add a checklist item", Modifier.weight(1f), 50, F.Text, 15, enter = ::add) { text = it }; IconBtn("plus", "add item", size = 50, drawn = 20, bg = Gold.color, ink = Gold.onSolid, radius = 18, act = ::add) }
    if (done > 0) ChipBtn(if (done == 1) "clear the ticked one" else "clear the $done ticked", C.sunk, C.said, icon = "trash") { store.act("ticked items cleared") { setListContent(n.id, Lines.withoutTicked(n.text, n.checked), emptyList()) } }
}

// ------------------------------------------------------------ a board
private fun Ui.stick(n: Note) { val id = Saved.newId(); writing = id; store.act { addSticky(n.id, id, "", n.stickies.size % 6) } }
/** One left blank was never really made; it goes off the board without a word. */
private fun Ui.leave(n: Note, id: String) { if (writing == id) writing = null; if (D.lists.firstOrNull { it.id == n.id }?.stickies?.firstOrNull { it.id == id }?.text?.isBlank() == true) store.quiet { deleteSticky(n.id, id) } }
@Composable private fun Ui.Stickies(n: Note) {
    val l = n.stickies.sortedBy { it.order }
    if (l.isEmpty()) { Empty("an empty board", "stick anything here: ideas, reminders, things to look up.", { Sign("board", 42, C.said) }) { ChipBtn("add a sticky", Gold.color, Gold.onSolid, tall = 44, size = 15, icon = "plus") { stick(n) } }; return }
    val order = remember(l.map { it.id }) { Sorting() }
    Down(13) {
        Aside("press a sticky to write on it · drag the dots to move it", wrap = true)
        Tiles(l, if (side) 190 else 150, 11, { it.id }) { i, s ->
            val ink = TintInk[s.color % 6]
            val tint = Tint[s.color % 6]
            val name = s.text.trim().lineSequence().first().ifEmpty { "this sticky" }
            Column(Modifier.slot(order, i).fillMaxWidth().sticker(tint, 16, 2, Offset(2f, 3f), if (order.to == i && order.from != i) C.red else mix(tint, 0.7f, C.ink)).padding(8.dp, 2.dp, 8.dp, 12.dp)) {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { Grip(order, i, name, ink, l.lastIndex) { _, to -> store.act { moveSticky(n.id, l[order.from ?: i].id, to) } }; Quiet("trash", "delete $name", drawn = 17, ink = ink) { if (writing == s.id) writing = null; store.act("sticky deleted") { deleteSticky(n.id, s.id) } } }
                if (writing == s.id) {
                    Field(s.text, "write something…", "sticky text", Modifier.fillMaxWidth(), 88, F.Text, 14.5, 10, many = true, focus = first(), ink = ink, bg = Color.White.copy(alpha = 0.45f), line = 0, away = { leave(n, s.id) }) { t -> store.act { updateSticky(n.id, s.id, t, null) } }
                    Row(Modifier.fillMaxWidth().padding(top = 5.dp)) { for ((k, c) in Tint.withIndex()) Box(Modifier.weight(1f).tap("colour ${k + 1}", chosen = k == s.color % 6, radius = 13) { store.act { updateSticky(n.id, s.id, null, k) } }.height(36.dp), Alignment.Center) { Dot(20, c, line = 2.5, ink = if (k == s.color % 6) C.ink else C.ink.copy(alpha = 0.35f)) } }
                } else Box(Modifier.tap("write on $name", quiet = true, radius = 10) { writing = s.id }.fillMaxWidth().heightIn(62.dp).padding(horizontal = 3.dp)) { T(s.text.ifEmpty { "write something…" }, F.Text, 14.5, ink, wrap = true, tall = 1.35f) }
            }
        }
        Footer("add a sticky", "plus", Gold.ink) { stick(n) }
    }
}

// ------------------------------------------------------------ a page as a picture
/** In the note's own colour, drawn clean and not as a copy of the screen. */
fun notePicture(ui: Ui, n: Note): Bitmap {
    val tint = Tint[n.color % 6]
    fun face(f: Int) = ResourcesCompat.getFont(ui.context, f) ?: Typeface.DEFAULT
    fun write(text: String, f: Int, size: Float, color: Color, wide: Int, struck: Boolean = false) = StaticLayout.Builder.obtain(text, 0, text.length, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = face(f); textSize = size; this.color = color.toArgb(); isStrikeThruText = struck }, wide).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0f, 1.12f).setIncludePad(false).build()
    val title = write(n.title, R.font.show, 80f, C.title, 1400)
    val lines = Lines.of(n.text, n.checked).map { l -> write(l.raw.ifEmpty { " " }, R.font.text, 60f, if (l.item && l.checked) C.said else C.word, 1488, l.item && l.checked) }
    val row = { x: StaticLayout -> maxOf(88, x.height + 24) }
    val high = 52 + 76 + title.height + 90 + 40 + lines.sumOf(row) + 92 + 52
    val k = minOf(1f, 9000f / high)
    val b = Bitmap.createBitmap((1680 * k).toInt(), (high * k).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    val c = android.graphics.Canvas(b).apply { scale(k, k); drawColor(mix(tint, 0.55f, C.wall).toArgb()) }
    val p = Paint(Paint.ANTI_ALIAS_FLAG)
    p.color = mix(tint, 0.3f, Color.White).toArgb(); c.drawRoundRect(52f, 52f, 1628f, high - 52f, 80f, 80f, p)
    p.style = Paint.Style.STROKE; p.strokeWidth = 10f; p.color = C.ink.toArgb(); c.drawRoundRect(57f, 57f, 1623f, high - 57f, 76f, 76f, p)
    var y = 128f
    p.style = Paint.Style.FILL; p.color = tint.toArgb(); c.drawCircle(126f, y + 46, 30f, p); p.style = Paint.Style.STROKE; p.strokeWidth = 8f; p.color = C.ink.toArgb(); c.drawCircle(126f, y + 46, 28f, p)
    fun put(x: StaticLayout, left: Float, top: Float) { c.save(); c.translate(left, top); x.draw(c); c.restore() }
    put(title, 184f, y); y += title.height + 6
    put(write("AppleDHD · ${Days.prettyFull(ui.today)}", R.font.text, 46f, C.said, 1400), 186f, y); y += 104
    p.strokeWidth = 4f; p.color = C.ink.copy(alpha = 0.14f).toArgb()
    for (l in lines) { val h = row(l); put(l, 96f, y + (h - l.height) / 2f); c.drawLine(96f, y + h, 1584f, y + h, p); y += h }
    return b
}
private fun Ui.saveNote(n: Note) {
    val slug = n.title.replace(Regex("""[^\p{L}\p{M}\p{N}]+"""), "-").trim('-').lowercase().take(60).ifEmpty { "note" }
    files.save("appledhd-$slug.png", "image/png") { to -> notePicture(this, n).compress(Bitmap.CompressFormat.PNG, 100, to); "note saved as a picture" }
}
