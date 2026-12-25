package com.appledhd.planner.core

import java.math.BigDecimal

/** Just enough JSON for the planner: maps, lists, words, numbers, true, false and null. It keeps the order things were written in. */
object Json {
    class Bad(message: String) : Exception(message)

    /** A number the way JavaScript writes it: 2, not 2.0. */
    fun number(n: Double): String = if (n == Math.rint(n) && kotlin.math.abs(n) < 1e15) n.toLong().toString() else BigDecimal(n.toString()).toPlainString()

    fun write(v: Any?, neat: Boolean = false) = StringBuilder().also { put(it, v, neat, "") }.toString()
    private fun put(o: StringBuilder, v: Any?, neat: Boolean, pad: String) {
        val inner = "$pad  "
        fun <T> all(open: Char, l: Collection<T>, close: Char, one: (T) -> Unit) {
            o.append(open)
            l.forEachIndexed { i, x -> if (i > 0) o.append(','); if (neat) o.append('\n').append(inner); one(x) }
            if (neat && l.isNotEmpty()) o.append('\n').append(pad)
            o.append(close)
        }
        when (v) {
            null -> o.append("null")
            is String -> text(o, v)
            is Boolean -> o.append(v)
            is Number -> o.append(number(v.toDouble()))
            is Map<*, *> -> all('{', v.entries, '}') { text(o, it.key as String); o.append(if (neat) ": " else ":"); put(o, it.value, neat, inner) }
            is Collection<*> -> all('[', v, ']') { put(o, it, neat, inner) }
            else -> throw Bad("cannot write ${v::class}")
        }
    }
    private fun text(o: StringBuilder, s: String) {
        o.append('"')
        for (c in s) when (c) {
            '"' -> o.append("\\\""); '\\' -> o.append("\\\\"); '\n' -> o.append("\\n"); '\r' -> o.append("\\r"); '\t' -> o.append("\\t")
            else -> if (c < ' ' || c in '\uD800'..'\uDFFF' && !paired(s, c)) o.append("\\u").append(c.code.toString(16).padStart(4, '0')) else o.append(c)
        }
        o.append('"')
    }
    /** Half an emoji left over from a cut would not survive being saved as text. */
    private fun paired(s: String, c: Char): Boolean = s.indices.none { i -> s[i] == c && (if (c.isHighSurrogate()) i + 1 >= s.length || !s[i + 1].isLowSurrogate() else i == 0 || !s[i - 1].isHighSurrogate()) }

    fun read(s: String): Any? = Reader(s).run { val v = value(0); space(); if (at < s.length) fail(); v }
    private class Reader(val s: String) {
        var at = 0
        fun fail(): Nothing = throw Bad("not readable at $at")
        fun space() { while (at < s.length && s[at] in " \n\r\t\uFEFF") at++ }
        fun eat(c: Char) = (at < s.length && s[at] == c).also { if (it) at++ }
        fun value(deep: Int): Any? {
            space()
            if (at >= s.length || deep > 60) fail()
            return when (s[at]) {
                '{' -> {
                    at++; val m = LinkedHashMap<String, Any?>(); space()
                    if (!eat('}')) do { space(); val k = text(); space(); if (!eat(':')) fail(); m[k] = value(deep + 1); space(); if (eat('}')) return m } while (eat(',').also { if (!it) fail() })
                    m
                }
                '[' -> { at++; val l = ArrayList<Any?>(); space(); if (!eat(']')) do { l += value(deep + 1); space(); if (eat(']')) return l } while (eat(',').also { if (!it) fail() }); l }
                '"' -> text()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> { val from = at; while (at < s.length && (s[at].isLetterOrDigit() || s[at] in "+-.")) at++; val n = s.substring(from, at); if (!NUMBER.matches(n)) fail(); n.toDouble() }
            }
        }
        fun <T> word(w: String, v: T): T { if (!s.startsWith(w, at)) fail(); at += w.length; return v }
        fun text(): String {
            if (!eat('"')) fail()
            val o = StringBuilder()
            while (true) {
                if (at >= s.length) fail()
                when (val c = s[at++]) {
                    '"' -> return o.toString()
                    '\\' -> { if (at >= s.length) fail(); when (val e = s[at++]) {
                        'n' -> o.append('\n'); 't' -> o.append('\t'); 'r' -> o.append('\r'); 'b' -> o.append('\b'); 'f' -> o.append('\u000C'); '"', '\\', '/' -> o.append(e)
                        'u' -> { if (at + 4 > s.length) fail(); o.append((s.substring(at, at + 4).toIntOrNull(16) ?: fail()).toChar()); at += 4 }
                        else -> fail()
                    } }
                    else -> if (c < ' ') fail() else o.append(c)
                }
            }
        }
    }
    private val NUMBER = Regex("""-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?""")
}
