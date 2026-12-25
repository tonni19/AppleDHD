package com.appledhd.planner.core

/** Tasks in words, the same ones everywhere. As src/lib/say.ts. */
object Say {
    /** When a task is, in one short line. [on] is the day it is being shown under, which matters once it lasts longer than one. */
    fun whenIs(t: PlanTask, on: String = t.date): String {
        if (t.someday) return "some day"
        val days = Shape.daysOf(t)
        if (days > 1) {
            val nth = "day ${Days.between(t.date, on) + 1} of $days"
            if (t.time != null && on == t.date) return "from ${Days.clock(t.time)} · $nth"
            return if (t.endTime != null && on == Days.add(t.date, Shape.span(t)) && t.endTime != "23:59") "until ${Days.clock(t.endTime)} · $nth" else nth
        }
        if (t.due) return if (t.time == null) "due this day" else "due ${Days.clock(t.time)}"
        if (t.time != null && t.endTime != null) return Days.timeRange(t.time, t.endTime) + if (Shape.overnight(t)) " the next day" else ""
        if (t.time != null) return Days.clock(t.time)
        if (t.fixed) return "all day"
        return if (t.effort != null) "any time · about ${Days.howLong(t.effort)}" else "any time"
    }
    /** The days it covers: "26 dec", or "26 dec to 28 dec". */
    fun dates(t: PlanTask, today: String) = if (Shape.daysOf(t) > 1) "${Days.pretty(t.date)} to ${Days.pretty(Days.add(t.date, Shape.span(t)))}" else Days.relative(t.date, today)
    /** "every day", "every monday", "mon, wed and fri", "every weekday". */
    fun repeats(r: Repeat, date: String): String {
        if (r.every == "day") return "every day"
        if (r.every == "month") return "every month"
        val d = r.days ?: return "every ${Days.LONG[Days.dow(date)]}"
        return when {
            d == listOf(1, 2, 3, 4, 5) -> "every weekday"
            d.size == 7 -> "every day"
            d.size == 1 -> "every ${Days.LONG[d[0]]}"
            else -> "${d.dropLast(1).joinToString { Days.SHORT[it] }} and ${Days.SHORT[d.last()]}"
        }
    }
    /** "today", "tomorrow", or the weekday with its date. */
    fun day(date: String, today: String) = if (Days.between(today, date) in -1..1) Days.relative(date, today) else "${Days.SHORT[Days.dow(date)]} ${Days.pretty(date)}"
}
