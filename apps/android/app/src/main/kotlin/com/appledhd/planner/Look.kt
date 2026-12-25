package com.appledhd.planner

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp

fun hex(s: String) = Color(0xFF000000 or s.drop(1).toLong(16))

/** The colours of one look. A screen says what a colour is for, never what it is, so the look can change without touching a screen. */
class Look(
    val name: String, wall: String, room: String, ground: String, card: String, paper: String, sunk: String, pale: String, hair: String, edge: String, ink: String, word: String, title: String, said: String, faint: String,
    veil: String, val veiled: Float, red: String, onRed: String, redSoft: String, redInk: String, lit: String, glow: String,
) {
    val wall = hex(wall); val room = hex(room); val ground = hex(ground); val card = hex(card); val paper = hex(paper); val sunk = hex(sunk); val pale = hex(pale); val hair = hex(hair); val edge = hex(edge); val ink = hex(ink)
    val word = hex(word); val title = hex(title); val said = hex(said); val faint = hex(faint); val veil = hex(veil); val red = hex(red); val onRed = hex(onRed); val redSoft = hex(redSoft); val redInk = hex(redInk); val lit = hex(lit); val glow = hex(glow)

    companion object {
        val all = listOf(
            Look("peach", "#fae5d8", "#f7c9b0", "#dfa287", "#fffaf6", "#ffffff", "#f8ece3", "#fdeadd", "#f0dccf", "#dcbcab", "#5b3227", "#40241d", "#4e2b22", "#7a5549", "#cfac9b", "#4a261c", 0.26f, "#c8432f", "#fffaf6", "#fcdfd6", "#99301f", "#ffefcf", "#ffd978"),
            Look("matcha", "#e6ecd9", "#cddab6", "#a9b989", "#fcfdf6", "#ffffff", "#eff3e4", "#eaf1dc", "#dee5cc", "#b9c4a0", "#3e4830", "#2d3323", "#353d29", "#5c6549", "#a9b48f", "#2a3220", 0.28f, "#4b7a42", "#fbfff6", "#d9ebcd", "#33582c", "#fff3cf", "#ffdf85"),
            Look("blueberry", "#e1e6f4", "#c5cfec", "#9ba8d3", "#fafbff", "#ffffff", "#edf0fa", "#e6eaf9", "#d9dff0", "#b1bbdc", "#3a3f63", "#282b45", "#31355a", "#575d80", "#a3acd0", "#242844", 0.3f, "#5360ad", "#fafbff", "#dde2f8", "#3c478d", "#fff1d2", "#ffdc85"),
        )
        fun of(name: String) = all.firstOrNull { it.name == name } ?: all[0]
    }
}

/** The colours of the look that is on. */
object C {
    var on by mutableStateOf(Look.all[0])
    val wall get() = on.wall
    val card get() = on.card
    val paper get() = on.paper
    val sunk get() = on.sunk
    val pale get() = on.pale
    val hair get() = on.hair
    /** The drawn outline. Only for what stands on the wall by itself: cards, pages, the main button. */
    val ink get() = on.ink
    /** The quieter outline, for everything inside a card. If all of it is outlined in ink, none of it stands out. */
    val edge get() = on.edge
    val word get() = on.word
    val title get() = on.title
    val said get() = on.said
    val faint get() = on.faint
    /** The one strong colour. It marks the thing to do next, so a screen has one of it, or two. */
    val red get() = on.red
    val onRed get() = on.onRed
    val redSoft get() = on.redSoft
    val redInk get() = on.redInk
    val lit get() = on.lit
    val glow get() = on.glow
    /** Tonni's line in the café, so the floor is drawn with the same ink. */
    val line = hex("#2b1b16")
    val shade get() = on.ink.copy(alpha = 0.16f)
}

class Cat(color: String, soft: String, ink: String, solid: String, onSolid: String, val name: String) { val color = hex(color); val soft = hex(soft); val ink = hex(ink); val solid = hex(solid); val onSolid = hex(onSolid) }
class Tone(val bg: Color, val ink: Color)

val Green = Cat("#7fae6b", "#e7f1dc", "#3c5c2c", "#b3d3a2", "#1f3514", "mild")
val Gold = Cat("#e6ab38", "#fdefd0", "#73500f", "#f5cd78", "#432c05", "important")
/** Deleting, a deadline close by and a budget gone over stay red in every look; the accent does not, since it can be green or blue. */
val Danger = Cat("#dc5f48", "#fce2db", "#93301f", "#f0a493", "#4c130a", "very important")
val Rose = Cat("#ec86a5", "#fde7ee", "#93315a", "#ec86a5", "#4d112c", "cycle")
val Plum = Cat("#a99ade", "#ece8f8", "#4b3b73", "#a99ade", "#2a1f4a", "budget")
/** The names older versions used are still read. */
fun catOf(cat: String) = when (cat) { "important", "presentation" -> Gold; "vimp", "exam", "deadline" -> Danger; else -> Green }

val GoalTone = Tone(Green.soft, Green.ink)
val CycleTone = Tone(Rose.soft, Rose.ink)
val BudgetTone = Tone(Plum.soft, Plum.ink)
val NoteTone = Tone(Gold.soft, Gold.ink)
val Brand get() = Tone(C.card, C.said)
val Plain get() = Tone(C.sunk, C.said)
val Pins = listOf(Gold.color, Rose.color, Green.color, Plum.color)
val Tint = listOf("#ffe9a8", "#ffc9d6", "#d3e9be", "#dcd4f2", "#ffd9bd", "#c9e6ea").map(::hex)
val TintInk = listOf("#7a5312", "#98305a", "#3a5a29", "#463668", "#8a4032", "#245e66").map(::hex)

/** A little of one colour in another. */
fun mix(a: Color, part: Float, b: Color) = lerp(b, a, part)
/** A day of the calendar, in the colour of the wall behind it, and one with a period on it. */
object Slip { val day get() = mix(C.on.room, 0.3f, C.card); val rose get() = mix(Rose.color, 0.2f, C.card) }
fun wash(t: Tone) = mix(t.bg, 0.38f, C.paper)
/** The line round something that can be pressed: in ink when it is the strong colour, quiet otherwise. */
fun pressed(bg: Color): Pair<Float, Color> = if (bg == C.red) 2.5f to C.ink else 2f to if (bg == Green.color || bg == Gold.color || bg == Rose.color || bg == Plum.color) mix(bg, 0.72f, C.ink) else C.edge
