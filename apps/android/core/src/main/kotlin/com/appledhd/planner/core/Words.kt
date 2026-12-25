package com.appledhd.planner.core

/** [due]: it said "due", "by" or "before", so the time is when it has to be finished. [effort]: minutes it said it would take, when that is not already its start and end. */
data class Heard(val title: String, val date: String? = null, val time: String? = null, val cat: String? = null, val repeat: Repeat? = null, val endDate: String? = null, val endTime: String? = null, val due: Boolean = false, val effort: Int? = null, val someday: Boolean = false, val found: Boolean = false)

/** Reads a task the way you would say it: "dsa exam friday 9am !!", "gym every monday 6:30pm". Only plain, unmistakable phrases count; anything else stays in the title. As src/lib/quickAdd.ts. */
object Words {
    private const val MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
    private const val DAY = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?"
    private const val TO = " ?(?:-|–|to|until|till) ?"
    private const val HALF = """(am|pm|a\.m\.|p\.m\.)"""
    private const val NUM = "([0-9]{1,2})"
    private const val TH = "(?:st|nd|rd|th)?"
    private val SPACES = Regex("""\s+""")
    private val seen = HashMap<String, Regex>()
    private fun loose(source: String) = synchronized(seen) { seen.getOrPut(source) { Regex(source, RegexOption.IGNORE_CASE) } }

    private fun monthOf(s: String) = Days.MONTHS.indexOfFirst { it.startsWith(s.take(3), true) } + 1
    private fun dowOf(s: String) = Days.LONG.indexOfFirst { it.startsWith(s.take(3), true) }
    private fun nextDow(from: String, dow: Int) = Days.add(from, (dow - Days.dow(from) + 7) % 7)
    private fun coming(day: Int, month: Int, today: String): String? {
        val y = today.take(4).toInt()
        for (year in listOf(y, y + 1)) {
            val first = "$year-${Days.two(month)}-01"
            if (day < 1 || day > Days.inMonth(first)) continue
            val d = first.take(8) + Days.two(day)
            if (d >= today) return d
        }
        return null
    }
    private fun clock(h: String, m: String, half: String): String? {
        var hour = h.toInt()
        val min = if (m == "") 0 else m.toInt()
        if (min > 59) return null
        if (half != "") { if (hour !in 1..12) return null; hour = hour % 12 + if (half[0].lowercaseChar() == 'p') 12 else 0 } else if (hour > 23) return null
        return "${Days.two(hour)}:${Days.two(min)}"
    }

    private operator fun MatchResult.get(i: Int) = groupValues[i]
    private fun MatchResult.n(i: Int) = groupValues[i].toInt()

    fun read(input: String, today: String): Heard {
        var rest = " ${input.trim().replace(SPACES, " ")} "
        var date: String? = null; var time: String? = null; var cat: String? = null; var endDate: String? = null; var endTime: String? = null; var repeat: Repeat? = null
        var length: Int? = null; var effort: Int? = null; var found = false; var due = false; var someday = false
        fun take(source: String, accept: (MatchResult) -> Boolean): Boolean {
            val m = loose("""(?<=\s)$source(?=[\s,;])""").find(rest) ?: return false
            if (!accept(m)) return false
            rest = rest.removeRange(m.range).replace(SPACES, " ").replace(loose(" ([,;])"), "$1"); found = true
            return true
        }
        fun every(e: String, d: String?): Boolean { repeat = Repeat(e); if (d != null) date = d; return true }
        fun on(d: String?): Boolean { if (d == null) return false; date = d; return true }
        fun at(t: String?): Boolean { if (t == null) return false; time = t; return true }

        if (!take("!{2,}") { cat = "vimp"; true }) take("!") { cat = "important"; true }

        // How long. Before the clock, so "for 2 hours" is never read as two o'clock.
        take("""(?:(?:it )?takes?(?: me)?(?: about)?|about|for(?: about)?) (?:([0-9]{1,3}(?:\.[0-9]{1,2})?)|an?) ?(hours?|hrs?|h|minutes?|mins?|m)(?: (?:and )?([0-9]{1,2}|a half)(?: ?(?:minutes?|mins?|m))?)?""") { m ->
            val n = if (m[1] == "") 1.0 else m[1].toDouble()
            val hours = m[2][0].lowercaseChar() == 'h'
            val more = m[3]
            val minutes = round(if (hours) n * 60 else n).toInt() + if (more == "") 0 else if (more == "a half") 30 else if (hours) more.toIntOrNull() ?: 0 else 0
            if (minutes !in 1..6000) false else { length = minutes; true }
        }

        // Repeats.
        fun several(names: String): Boolean {
            val days = loose(DAY).findAll(names).map { dowOf(it.value) }.distinct().sorted().toList()
            repeat = Repeat("week", null, days)
            var first = today
            while (Days.dow(first) !in days) first = Days.add(first, 1)
            date = first
            return true
        }
        take("every ((?:$DAY)(?:(?:, ?and |, ?| and | ?& ?| )(?:$DAY))+)") { several(it[1]) } || take("every (?:weekday|working day)") { several("mon tue wed thu fri") } || take("every weekend") { several("sat sun") }
            || take("every ($DAY)") { every("week", nextDow(today, dowOf(it[1]))) } || take("(?:every ?day|daily)") { every("day", null) } || take("(?:every week|weekly)") { every("week", null) } || take("(?:every month|monthly)") { every("month", null) }

        // Several days.
        fun over(from: String?, to: String?): Boolean { if (from == null || to == null || to <= from) return false; date = from; endDate = to; return true }
        fun next(from: String, dow: Int) = nextDow(Days.add(from, 1), dow)
        val tomorrow = Days.add(today, 1)
        if (repeat == null)
            take("(?:from )?$NUM$TH$TO$NUM$TH ($MONTH)") { m -> val to = coming(m.n(2), monthOf(m[3]), today); over(if (to != null && m.n(1) < m.n(2)) Days.add(to, m.n(1) - m.n(2)) else null, to) }
                || take("(?:from )?$NUM$TH ($MONTH)$TO$NUM$TH ($MONTH)") { m -> val from = coming(m.n(1), monthOf(m[2]), today); over(from, from?.let { coming(m.n(3), monthOf(m[4]), it) }) }
                || take("(?:from )?($MONTH) $NUM$TH$TO$NUM$TH") { m -> val from = coming(m.n(2), monthOf(m[1]), today); over(from, from?.let { coming(m.n(3), monthOf(m[1]), it) }) }
                || take("(?:from )?($DAY)$TO($DAY)") { m -> val from = nextDow(today, dowOf(m[1])); over(from, next(from, dowOf(m[2]))) }
                || take("(?:from )?(today|tomorrow)$TO($DAY)") { m -> val from = if (m[1].equals("today", true)) today else tomorrow; over(from, next(from, dowOf(m[2]))) }

        // The day. "due", "by" and "before" say that it is a deadline, whatever kind of day follows.
        if (date == null && repeat == null) take("some ?day") { someday = true; true }
        var kept: String? = null
        if (repeat == null && endDate == null) loose("""(?<=\s)(?:due(?: (?:on|by|at))?|by|before) (?=today|tonight|tomorrow|tmrw|next|noon|midnight|[0-9]|$MONTH|(?:$DAY)(?![\p{L}0-9]))""").find(rest)?.let { kept = rest; rest = rest.removeRange(it.range) }
        if (date == null && !someday)
            take("(?:day after tomorrow)") { on(Days.add(today, 2)) } || take("(?:tomorrow|tmrw|tmr)") { on(tomorrow) } || take("(?:today)") { on(today) } || take("(?:tonight)") { time = "20:00"; on(today) }
                || take("in ([0-9]{1,3}) days?") { on(Days.add(today, it.n(1))) } || take("(?:on )?([0-9]{4}-[0-9]{2}-[0-9]{2})") { on(it[1].takeIf(Days::isDay)) }
                || take("(?:on (?:the )?|by )?$NUM$TH(?: of)? ($MONTH)") { on(coming(it.n(1), monthOf(it[2]), today)) } || take("(?:on |by )?($MONTH) $NUM$TH") { on(coming(it.n(2), monthOf(it[1]), today)) }
                || take("next ($DAY)") { on(Days.add(nextDow(tomorrow, dowOf(it[1])), 7)) } || take("next week") { on(Days.add(today, 7)) }
                || take("(?:on|by|this|coming) ($DAY)") { on(nextDow(tomorrow, dowOf(it[1]))) } || take("(${Days.LONG.joinToString("|")})") { on(nextDow(tomorrow, dowOf(it[1]))) }

        // The time.
        fun times(from: String?, to: String?): Boolean { if (from == null || to == null || from == to) return false; time = from; endTime = to; return true }
        if (!someday)
            take("(?:from |at )?$NUM(?:[:.]([0-9]{2}))? ?$HALF?$TO$NUM(?:[:.]([0-9]{2}))? ?$HALF") { m ->
                val to = clock(m[4], m[5], m[6])
                if (m[3] != "") return@take times(clock(m[1], m[2], m[3]), to)
                // "3-5pm" is both in the afternoon, "11-1pm" is not: the half that makes it the shorter one.
                val same = clock(m[1], m[2], m[6])
                times(if (same != null && to != null && same < to) same else clock(m[1], m[2], if (m[6][0].lowercaseChar() == 'p') "am" else "pm"), to)
            }
                || take("(?:from |at )?$NUM:([0-9]{2})$TO$NUM:([0-9]{2})") { times(clock(it[1], it[2], ""), clock(it[3], it[4], "")) }
                || take("(?:at |by |@ ?)?$NUM(?:[:.]([0-9]{2}))? ?$HALF") { at(clock(it[1], it[2], it[3])) } || take("(?:at |by |@ ?)?$NUM:([0-9]{2})") { at(clock(it[1], it[2], "")) }
                || take("(?:at |by )?(?:noon|midday)") { at("12:00") } || take("(?:at |by )?midnight") { at("23:59") }
        kept?.let { if (date != null || time != null) due = true else rest = it }

        val takes = length
        val from = time
        if (due) { endTime = null; effort = takes }
        else if (takes != null) { if (from != null && endTime == null) endTime = Shape.toClock(Shape.toMin(from) + takes) else if (endTime == null) effort = takes }

        // A dangling "on" or "at" left by the phrase that followed it.
        val title = rest.trim().replace(Regex("""^[\s,·-]+|[\s,·-]+$"""), "").replace(loose(" (?:on|at|by|for|from|due)$"), "").replace(Regex("""[\s,·-]+$"""), "").trim()
        return if (title == "") Heard(input.trim()) else Heard(title, date, time, cat, repeat, endDate, endTime, due, effort, someday, found)
    }
}
