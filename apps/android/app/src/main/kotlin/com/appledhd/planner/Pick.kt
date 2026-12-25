package com.appledhd.planner

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import java.time.LocalDate

// A day, a time, one of a list: each opens as a small card in the middle, in the app's own hand.

@Composable private fun Face(says: String, set: Boolean, icon: String, name: String, m: Modifier, tall: Int, open: () -> Unit) =
    Across(6, m.tap("$name: $says", radius = 16, act = open).heightIn(tall.dp).sticker(C.paper, 16).padding(13.dp, 0.dp, 11.dp, 0.dp)) { T(says, if (set) F.Strong else F.Text, 15, if (set) C.word else C.said, Modifier.weight(1f), snug = true); Sign(icon, 16, C.said) }

/** A day, picked from a small month, with the answers people give most above it. With [blank] it can be taken off again. */
@Composable fun Ui.DateField(date: String?, name: String, m: Modifier = Modifier, min: String? = null, max: String? = null, blank: Boolean = false, tall: Int = 50, empty: String = "pick a day", to: (String?) -> Unit) {
    val says = date?.let { "${if (it == today) "today" else Days.SHORT[Days.dow(it)]}, ${Days.pretty(it)}${if (it.take(4) == today.take(4)) "" else " ${it.take(4)}"}" }
    val take by rememberUpdatedState(to)
    Face(says ?: empty, says != null, "calendar", name, m, tall) { pickDate(date, name, min, max, blank) { take(it) } }
}
fun Ui.pickDate(date: String?, name: String, min: String?, max: String?, blank: Boolean, to: (String?) -> Unit) {
    var v by mutableStateOf(Ui.monthOf(date ?: if (min != null && today < min) min else today))
    fun free(d: String) = (min == null || d >= min) && (max == null || d <= max)
    fun turn(by: Long) { val d = LocalDate.of(v.first, v.second, 1).plusMonths(by); v = d.year to d.monthValue }
    show(Sheet("pick", name, width = 350, small = true) { s ->
        fun take(d: String?) { s.leaving = true; to(d) }
        val offers = listOf("today" to today, "tomorrow" to Days.add(today, 1), "next monday" to Days.add(Days.weekFrom(today, 1), 7)).filter { free(it.second) }.distinctBy { it.second }
        if (offers.isNotEmpty()) Across(6) { for ((text, d) in offers) Pill(text, d == date, Modifier.weight(if (text.length > 9) 1.5f else if (text.length > 6) 1.2f else 0.8f), size = 13, tight = true) { take(d) } }
        Across(6) { T("${Days.MONTHS[v.second - 1]} ${v.first}", F.Show, 18, m = Modifier.weight(1f).padding(start = 5.dp)); IconBtn("chevronLeft", "previous month", drawn = 15) { turn(-1) }; IconBtn("chevronRight", "next month", drawn = 15) { turn(1) } }
        val cells = Rules.month(v.first, v.second, S.weekStart)
        Down(2) {
            Row(Modifier.fillMaxWidth()) { for (w in Days.weekNames(S.weekStart)) Aside(w, 14.5, m = Modifier.weight(1f), align = TextAlign.Center) }
            Seven(cells.size, 0) { i -> val c = cells[i]; Box(Modifier.tap(Days.prettyFull(c.key), free(c.key), c.key == date, quiet = true, radius = 14) { take(c.key) }.fillMaxWidth().height(42.dp), Alignment.Center) { DayMark(c.day, c.key == date, c.key == today, 34, 14.5, if (c.inMonth) F.Strong else F.Text, if (c.inMonth) C.word else C.said) } }
        }
        if (blank && date != null) Link("take the date off", m = Modifier.align(Alignment.CenterHorizontally)) { take(null) }
    })
}

private val TYPED = Regex("""^\s*([0-9]{1,2})(?:[:.\s]?([0-9]{2}))?\s*([ap])?m?\s*$""", RegexOption.IGNORE_CASE)
/** 6:40, 640pm, 18.40: a time however it is usually written. On its own, "6:40" means the half of the day already chosen. */
fun typed(text: String, late: Boolean): String? {
    val f = TYPED.find(text)?.groupValues ?: return null
    var h = f[1].toInt()
    val m = if (f[2] == "") 0 else f[2].toInt()
    if (f[3] != "" && h in 1..12) h = h % 12 + if (f[3].equals("p", true)) 12 else 0 else if (f[3] == "" && h in 1..11 && late) h += 12
    return if (h > 23 || m > 59) null else "${Days.two(h)}:${Days.two(m)}"
}
/** Tap the hour, tap the minutes. Anything in between can be typed. */
@Composable fun Ui.TimeField(time: String?, name: String, m: Modifier = Modifier, blank: Boolean = false, tall: Int = 50, empty: String = "no time", to: (String?) -> Unit) {
    val take by rememberUpdatedState(to)
    Face(time?.let(Days::clock) ?: empty, time != null, "clock", name, m, tall) { pickTime(time, name, blank) { take(it) } }
}
fun Ui.pickTime(time: String?, name: String, blank: Boolean, to: (String?) -> Unit) {
    var h by mutableStateOf(time?.take(2)?.toInt())
    var m by mutableIntStateOf(time?.substring(3, 5)?.toInt() ?: 0)
    var late by mutableStateOf(h == null || h!! >= 12)
    var own by mutableStateOf("")
    var bad by mutableStateOf(false)
    fun set(hour: Int, pm: Boolean) { h = hour % 12 + if (pm) 12 else 0 }
    show(Sheet("pick", name, width = 340, small = true) { s ->
        fun take(t: String?) { s.leaving = true; if (t != time) to(t) }
        fun done() { if (own.isNotBlank()) { val t = typed(own, late); if (t == null) bad = true else take(t) } else if (h != null) take("${Days.two(h!!)}:${Days.two(m)}") else s.leaving = true }
        val twelve = h?.let { if (it % 12 == 0) 12 else it % 12 }
        val cell: @Composable RowScope.(String, Boolean, Boolean, () -> Unit) -> Unit = { text, on, can, act -> Box(Modifier.weight(1f).tap(text, can, on, radius = 13, act = act).height(44.dp).background(if (on) C.ink else C.sunk, androidx.compose.foundation.shape.RoundedCornerShape(13.dp)), Alignment.Center) { T(text, F.Strong, 15, if (on) C.onRed else C.title) } }
        Across(8) { T(h?.let { Days.clock("${Days.two(it)}:${Days.two(m)}") } ?: "what time?", F.Show, 24, if (h == null) C.said else C.title, Modifier.weight(1f)); Segments(late, Triple(false, "am", "morning"), Triple(true, "pm", "afternoon")) { late = it; twelve?.let { t -> set(t, late) } } }
        Down(6) {
            Aside("hour")
            for (row in listOf(12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11).chunked(4)) Across(6) { for (x in row) cell("$x", x == twelve, true) { set(x, late) } }
            Aside("minutes")
            Across(6) { for (x in sortedSetOf(0, 15, 30, 45, m)) cell(":${Days.two(x)}", h != null && x == m, h != null) { m = x; take("${Days.two(h!!)}:${Days.two(x)}") } }
        }
        Across(8) { Aside("or exactly"); Field(own, "6:40", "exact time", Modifier.width(92.dp), 44, F.Text, 15, 13, bad = bad, enter = ::done) { own = it; bad = false }; if (blank && time != null) Link("clear") { take(null) }; Spacer(Modifier.weight(1f)); First("done", tall = 46, size = 15, m = Modifier.width(78.dp), act = ::done) }
    })
}
/** One of a list, with what it is now on the button. */
@Composable fun <V> Ui.Choice(name: String, value: V, all: List<Pair<V, String>>, to: (V) -> Unit) = Across(8, Modifier.tap("$name: ${all.firstOrNull { it.first == value }?.second}", radius = 16) {
    show(Sheet("choice", name, width = 340, small = true) { s -> Down(2) { for ((v, label) in all) { val on = v == value; Across(14, Modifier.tap(label, chosen = on, quiet = true, radius = 14) { s.leaving = true; to(v) }.fillMaxWidth().heightIn(46.dp).background(if (on) C.redSoft else androidx.compose.ui.graphics.Color.Transparent, androidx.compose.foundation.shape.RoundedCornerShape(14.dp)).padding(horizontal = 13.dp)) { T(label, if (on) F.Strong else F.Text, 15, if (on) C.redInk else C.word, Modifier.weight(1f)); if (on) Sign("check", 13, C.redInk, weight = 3f) } } } })
}.heightIn(44.dp).sticker(C.paper, 16).padding(horizontal = 12.dp)) { T(all.firstOrNull { it.first == value }?.second ?: "", F.Strong, 14, C.word); Sign("chevronDown", 13, C.said, weight = 3f) }

/** A number however it is typed: with a comma or a point, or nothing for none. */
fun number(t: String) = t.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it.isFinite() } ?: 0.0
val Digits = KeyboardType.Decimal
