package com.appledhd.planner.core

data class Line(val index: Int, val raw: String, val item: Boolean, val checked: Boolean, val label: String)

/** A page is plain text; a line that begins with a dash or a star is something to tick. Ticks are kept by line number and move with their line. */
object Lines {
    private val ITEM = Regex("""^(\s*)([-*])\s+(.*)$""")
    private val OLD_MARK = Regex("""^\[([ xX]?)]\s*""")

    fun of(text: String, ticked: Collection<Int> = emptyList()) = text.split('\n').mapIndexed { i, raw ->
        val m = ITEM.find(raw)
        if (m != null) Line(i, raw, true, i in ticked, m.groupValues[3].replaceFirst(OLD_MARK, "")) else Line(i, raw, false, false, raw)
    }
    /** How many things there are to tick, and how many are ticked. */
    fun progress(text: String, ticked: Collection<Int>): Pair<Int, Int> { val l = of(text, ticked).filter { it.item }; return l.size to l.count { it.checked } }
    fun toggle(ticked: List<Int>, i: Int) = if (i in ticked) ticked - i else ticked + i
    fun append(text: String, label: String): String {
        if (label.isBlank()) return text
        val body = text.trimEnd()
        return (if (body == "") "" else body + "\n") + "- " + label.trim()
    }
    fun move(text: String, from: Int, to: Int): String {
        val l = text.split('\n').toMutableList()
        if (from !in l.indices || to !in l.indices || from == to) return text
        l.add(to, l.removeAt(from))
        return l.joinToString("\n")
    }
    fun moveTicks(ticked: List<Int>, from: Int, to: Int) = ticked.map { i -> if (i == from) to else if (from < to && i > from && i <= to) i - 1 else if (from > to && i >= to && i < from) i + 1 else i }
    fun withoutTicked(text: String, ticked: Collection<Int>) = of(text, ticked).filter { !it.checked }.joinToString("\n") { it.raw }

    /** Keeps ticks on their lines after free typing. What stands before and after the change keeps its ticks; lines inside it lose theirs. */
    fun realign(old: String, now: String, ticked: List<Int>): List<Int> {
        val a = old.split('\n')
        val b = now.split('\n')
        if (a.size == b.size) return ticked
        var head = 0
        while (head < a.size && head < b.size && a[head] == b[head]) head++
        var tail = 0
        while (tail < a.size - head && tail < b.size - head && a[a.size - 1 - tail] == b[b.size - 1 - tail]) tail++
        return ticked.filter { it < head || it >= a.size - tail }.map { if (it < head) it else it + b.size - a.size }
    }
    fun fromOldMarks(text: String): Pair<String, List<Int>> {
        val ticked = mutableListOf<Int>()
        if ('[' !in text) return text to ticked
        val clean = text.split('\n').mapIndexed { i, raw ->
            val m = ITEM.find(raw) ?: return@mapIndexed raw
            val (indent, mark, rest) = m.destructured
            val k = OLD_MARK.find(rest) ?: return@mapIndexed raw
            if (k.groupValues[1].lowercase() == "x") ticked += i
            "$indent$mark ${rest.substring(k.value.length)}"
        }
        return clean.joinToString("\n") to ticked
    }
    fun fromLabels(text: String, labels: List<String>): List<Int> {
        val left = labels.groupingBy { it.trim() }.eachCount().toMutableMap()
        return of(text).filter { it.item }.mapNotNull { x -> val k = x.label.trim(); val n = left[k] ?: 0; if (n > 0) { left[k] = n - 1; x.index } else null }
    }
}
