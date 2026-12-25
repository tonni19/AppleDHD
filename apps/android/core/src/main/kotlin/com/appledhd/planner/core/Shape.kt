package com.appledhd.planner.core

/**
 * What a task may look like. It can be several things (at a time, over days, due, for whenever), and each mix of fields has one meaning.
 * [settle] is the only place that decides which, so the form, the words, a dragged block and an old backup all end up the same. As src/lib/shape.ts.
 */
object Shape {
    private const val DAY = 1440
    fun toMin(t: String) = t.take(2).toInt() * 60 + t.substring(3, 5).toInt()
    /** Minutes since midnight as "HH:MM". Midnight at the end of a day is the start of the next. */
    fun toClock(min: Double): String { val m = ((round(min).toInt() % DAY) + DAY) % DAY; return "${Days.two(m / 60)}:${Days.two(m % 60)}" }
    fun toClock(min: Int) = toClock(min.toDouble())

    /** Days after the first one that it still runs. */
    fun span(t: PlanTask) = if (t.endDate != null) maxOf(0, Days.between(t.date, t.endDate)) else 0
    /** How long it runs from start to end, when it has both. */
    fun length(t: PlanTask): Int? = if (t.time != null && t.endTime != null) toMin(t.endTime) + span(t) * DAY - toMin(t.time) else null
    /** It ends the next morning, but it belongs to the evening it began. */
    fun overnight(t: PlanTask) = span(t) == 1 && (length(t) ?: DAY) < DAY
    /** How many days it takes up in a list or a month. */
    fun daysOf(t: PlanTask) = if (overnight(t)) 1 else span(t) + 1
    /** The weekdays a weekly repeat lands on. */
    fun weekdays(date: String, r: Repeat?) = r?.days?.takeIf { it.isNotEmpty() } ?: listOf(Days.dow(date))

    /** Turns whatever was asked for into something that can happen. */
    fun settle(task: PlanTask): PlanTask {
        var t = task.copy(note = task.note?.takeIf { it != "" }, session = null)
        if (t.someday) t = t.copy(time = null, repeat = null, due = false, fixed = false, endDate = null, endTime = null, remind = null)
        t = if (t.due) t.copy(repeat = null, fixed = false, endDate = null, endTime = null) else t.copy(sessions = emptyList())

        if (t.time == null) t = t.copy(endTime = null)
        if (t.endDate != null && t.endDate!! <= t.date) t = t.copy(endDate = null)
        // An end that is not after the start can only mean the next morning.
        if (t.time != null && t.endTime != null && t.endDate == null && t.endTime!! <= t.time!!) t = t.copy(endDate = Days.add(t.date, 1))
        // Days with a start but no end time would have no length, so they run through the whole last day.
        if (t.time != null && t.endDate != null && t.endTime == null) t = t.copy(endTime = "23:59")
        // Something with a start and an end already says how long it takes.
        if (t.endTime != null) t = t.copy(effort = null)

        if (t.repeat == null) return t
        val r = sensible(t)
        t = t.copy(repeat = r)
        if (t.endDate != null && !overnight(t)) {
            // One turn has to be over before the next begins.
            val most = if (r.every == "day" || r.days != null) 0 else if (r.every == "week") 6 else 27
            if (span(t) > most) t = t.copy(endDate = if (most > 0) Days.add(t.date, most) else null)
            if (t.endDate == null && t.time != null && t.endTime != null && t.endTime!! <= t.time!!) t = t.copy(endTime = null)
        }
        // The first day of "mondays and wednesdays" has to be one of them.
        if (r.days != null) {
            val span = span(t)
            var first = t.date
            while (Days.dow(first) !in r.days) first = Days.add(first, 1)
            if (first != t.date) t = t.copy(date = first, endDate = if (t.endDate == null) null else Days.add(first, span), repeat = if (r.until != null && r.until < first) r.copy(until = first) else r)
        }
        return t
    }
    /** A repeat that stops before it starts would never happen at all, so it runs at least once. */
    private fun sensible(t: PlanTask): Repeat {
        val r = t.repeat!!
        val days = if (r.every == "week") (r.days ?: emptyList()).distinct().sorted() else emptyList()
        val own = days.size == 1 && days[0] == Days.dow(t.date)
        return Repeat(r.every, if (r.until != null && r.until < t.date) t.date else r.until, if (days.isNotEmpty() && !own) days else null)
    }
}
