package com.appledhd.planner.core

import java.text.DecimalFormat
import java.text.NumberFormat
import java.time.LocalDate
import kotlin.math.floor

/** Halves go up, as they do in every other AppleDHD. */
fun round(n: Double) = floor(n + 0.5)
fun round2(n: Double) = round(n * 100) / 100

data class Reminder(val key: String, val taskId: String, val date: String, val title: String, val body: String, val at: Double)
data class GoalStats(val daysDone: Int, val hoursDone: Double, val targetHours: Double, val pct: Int, val todayHours: Double, val finishBy: String, val expectedByNow: Double, val complete: Boolean, val paceFromHere: Double?)
data class CycleInfo(val length: Int, val duration: Int, val lastStart: String?, val ongoing: Period?, val nextStart: String?, val dayOfCycle: Int?, val daysUntilNext: Int?, val estimated: Boolean)
data class DayRange(val from: String, val to: String, val days: Int)
data class Cell(val key: String, val day: Int, val inMonth: Boolean)
/** [rested]: yesterday was the day off, and the run is still going. */
data class StreakInfo(val current: Int, val best: Int, val activeToday: Boolean, val rested: Boolean)

/** Everything the planner works out from what is saved. The same rules as src/lib/logic.ts, checked against the same answers. */
object Rules {
    // ------------------------------------------------------------ tasks
    /** Does one turn of this task begin on this date? */
    private fun startsOn(t: PlanTask, date: String): Boolean {
        val r = t.repeat ?: return t.date == date
        if (date < t.date || r.until != null && date > r.until || date in t.skipDates) return false
        if (r.every == "day") return true
        if (r.every == "week") return r.days?.contains(Days.dow(date)) ?: (Days.between(t.date, date) % 7 == 0)
        return date.substring(8) == t.date.substring(8)                // the 31st does not come in shorter months, rather than sliding into the next one
    }
    /** The first day of the turn that covers this date, or null when none does. */
    fun startOf(t: PlanTask, date: String): String? {
        if (t.someday) return null
        for (back in 0 until Shape.daysOf(t)) { val start = if (back == 0) date else Days.add(date, -back); if (startsOn(t, start)) return start }
        return null
    }
    fun occursOn(t: PlanTask, date: String) = startOf(t, date) != null
    /** One turn of a repeating task, shaped like any other task, so nothing else has to know what a repeat is. Its date is the day this turn began. */
    fun occurrenceOn(t: PlanTask, date: String): PlanTask {
        if (t.repeat == null) return t
        val start = startOf(t, date) ?: return t
        return t.copy(date = start, endDate = if (t.endDate == null) null else Days.add(start, Shape.span(t)), done = start in t.doneDates, order = t.dayOrder?.get(date) ?: 0.0)
    }

    /** The rows for the time set aside for something due later. A finished task keeps only the ones that happened. */
    fun sessionRows(t: PlanTask) = t.sessions.filter { it.done || !t.done }.map { s ->
        val end = Shape.toMin(s.time) + s.minutes
        PlanTask(id = "${t.id}#${s.id}", title = t.title, cat = t.cat, date = s.date, time = s.time, endTime = Shape.toClock(end), endDate = if (end >= 1440) Days.add(s.date, 1) else null, done = s.done, remind = t.remind, createdAt = t.createdAt, session = s.id, note = t.note, steps = t.steps)
    }
    /** Which task, and which session of it, a row stands for. */
    fun rowId(id: String): Pair<String, String?> { val at = id.indexOf('#'); return if (at < 0) id to null else id.substring(0, at) to id.substring(at + 1) }

    val byPlace = Comparator<PlanTask> { a, b ->
        when {
            a.order != b.order -> if (a.order == 0.0) 1 else if (b.order == 0.0) -1 else a.order.compareTo(b.order)
            a.time != b.time -> if (a.time == null) -1 else if (b.time == null) 1 else a.time.compareTo(b.time)
            else -> a.createdAt.compareTo(b.createdAt)
        }
    }

    fun on(tasks: Iterable<PlanTask>, date: String): List<PlanTask> = tasks.flatMap { t -> (if (occursOn(t, date)) listOf(occurrenceOn(t, date)) else emptyList()) + sessionRows(t).filter { it.date == date } }.sortedWith(byPlace)
    /** Still wants doing. A class or a birthday happens by itself, so it never does. */
    fun open(t: PlanTask) = !t.done && !t.fixed
    /** What is left to do, then what is finished, each in its own order. */
    fun openFirst(l: List<PlanTask>) = l.filter { !it.done } + l.filter { it.done }
    /** Done every single day: worth doing, but no news on a calendar or a list of what is ahead. */
    fun daily(t: PlanTask) = t.repeat?.every == "day"
    /** The background of a week: daily habits, and classes that come round by themselves. */
    fun routine(t: PlanTask) = daily(t) || t.fixed && t.repeat != null

    fun inRange(tasks: Iterable<PlanTask>, from: String, to: String): Map<String, List<PlanTask>> {
        val all = HashMap<String, MutableList<PlanTask>>()
        fun put(d: String, t: PlanTask) { all.getOrPut(d) { mutableListOf() } += t }
        for (t in tasks) {
            for (s in sessionRows(t)) if (s.date in from..to) put(s.date, s)
            if (t.someday) continue
            val days = Shape.daysOf(t)
            fun spread(start: String) { for (i in 0 until days) { val d = Days.add(start, i); if (d in from..to) put(d, occurrenceOn(t, d)) } }
            val r = t.repeat
            if (r == null) { spread(t.date); continue }
            val last = if (r.until != null && r.until < to) r.until else to
            var at = maxOf(t.date, Days.add(from, 1 - days))
            var n = 0
            while (at <= last && n++ < 400) { if (startsOn(t, at)) spread(at); at = Days.add(at, 1) }
        }
        return all.mapValues { it.value.sortedWith(byPlace) }
    }
    fun next(t: PlanTask, after: Double, limit: Int, horizon: Int): List<PlanTask> {
        if (t.someday) return emptyList()
        if (t.repeat == null) return if (!t.done && Days.at(t.date, t.time) > after) listOf(t) else emptyList()
        val l = mutableListOf<PlanTask>()
        val start = Days.iso(Days.moment(after))
        var at = maxOf(t.date, start)
        val last = Days.add(start, horizon)
        var n = 0
        while (at <= last && l.size < limit && n++ < 400) { if (startsOn(t, at) && at !in t.doneDates && Days.at(at, t.time) > after) l += occurrenceOn(t, at); at = Days.add(at, 1) }
        return l
    }
    fun upcoming(tasks: List<PlanTask>, now: Double, horizon: Int) = tasks.filter { !routine(it) }.flatMap { next(it, now, 3, horizon) }.sortedBy { Days.at(it.date, it.time) }
    /** Tasks whose day went by without a tick, the latest first. Repeating ones are left out: the next is already coming. */
    fun slipped(tasks: List<PlanTask>, today: String, within: Int = 30): List<PlanTask> {
        val from = Days.add(today, -within)
        return tasks.filter { it.repeat == null && !it.someday && open(it) && lastDay(it) < today && lastDay(it) >= from }.sortedWith(compareByDescending<PlanTask> { lastDay(it) }.then(byPlace))
    }
    /** The last day it is listed on. */
    fun lastDay(t: PlanTask) = Days.add(t.date, Shape.daysOf(t) - 1)
    /** Kept for some day, the newest thought first. */
    fun someDay(tasks: List<PlanTask>) = tasks.filter { it.someday && !it.done }.sortedByDescending { it.createdAt }
    /** A repeating task's steps start afresh every time; anything else is ticked once. */
    fun stepDone(t: PlanTask, s: Step) = if (t.repeat == null) s.doneOn != null else s.doneOn == t.date
    /** The first step not ticked yet, for this turn of the task. */
    fun nextStep(t: PlanTask) = t.steps.firstOrNull { !stepDone(t, it) }
    /** The task that gives its day a colour: the first that is not done, in the order they were put. */
    fun lead(l: List<PlanTask>) = l.sortedWith(byPlace).firstOrNull(::open)

    // ------------------------------------------------------------ reminders
    private val atOnce = listOf("it's time. you've got this.", "your gentle nudge. one small step is enough.", "hello from past you. it's time!", "no need to be perfect, just begin.", "right now is the moment. go gently.", "you planned for this. let's do it.")
    private val soon = listOf("a good moment to wrap up what you're doing.", "grab some water and get ready.", "stretch, breathe, then head over.", "a heads-up so it doesn't sneak up on you.", "finish your thought, then get going.")
    private val hour = listOf("plenty of time to get ready, no rush.", "a calm heads-up so you can plan around it.", "a nice time to set out what you need.", "still time for a snack first.")
    private val dayBefore = listOf("future you will be glad you know.", "tonight is a good time to get anything you need ready.", "one sleep away. you're on top of this.", "a little heads-up, so tomorrow feels easy.")
    private fun pick(lines: List<String>, key: String) = lines[(key.hashCode().toUInt() % lines.size.toUInt()).toInt()]
    /** When it is, then something kind. The smallest way in, when there is one, says more than any encouragement. */
    fun nudge(lead: Int, time: String?, key: String, isDue: Boolean = false, step: String? = null): String {
        fun line(lines: List<String>) = if (step == null) pick(lines, key) else "first step: $step"
        val due = if (isDue) "due " else ""
        if (lead <= 0) return if (isDue) "this is when it is due. ${line(atOnce)}" else line(atOnce)
        if (lead < 60) return "${due}in $lead minutes. ${line(soon)}"
        if (lead < 1440) { val h = round(lead / 60.0).toInt(); return "${due}in ${if (h == 1) "an hour" else "$h hours"}. ${line(hour)}" }
        return "${due}tomorrow${if (time == null) "" else " at ${Days.clock(time)}"}. ${line(dayBefore)}"
    }
    fun reminders(tasks: List<PlanTask>, now: Double, horizon: Int): List<Reminder> = tasks.flatMap { listOf(it) + sessionRows(it) }.flatMap { t ->
        val mins = t.remind ?: return@flatMap emptyList()
        val lead = mins * 60000.0
        next(if (t.time == null) t.copy(time = "09:00") else t, now + lead, 64, horizon).map { o -> val key = if (t.repeat == null) t.id else "${t.id}:${o.date}"; Reminder(key, t.id, o.date, t.title, nudge(mins, t.time, key, t.due, nextStep(o)?.text), Days.at(o.date, o.time) - lead) }
    }

    // ------------------------------------------------------------ goals
    fun stats(g: Goal, today: String): GoalStats {
        val worked = g.log.values.filter { it > 0 }
        val done = worked.sum()
        val target = round2(g.perDay * g.targetD)
        val start = if (g.startDate == "") today else g.startDate
        val by = Days.add(start, g.targetD - 1)
        val left = Days.between(today, by) + 1                          // what is done today is part of today's share, not taken off the days to come
        val elapsed = minOf(g.targetD, maxOf(0, Days.between(start, today) + 1))
        val now = g.log[today] ?: 0.0
        return GoalStats(worked.size, round2(done), target, if (target > 0) minOf(100.0, round(done / target * 100)).toInt() else 0, round2(now), by, round2(g.perDay * elapsed), target > 0 && done >= target, if (left > 0) round2(maxOf(0.0, target - (done - now)) / left) else null)
    }
    /** At most two decimals, and none that say nothing. */
    fun num(n: Double) = Json.number(round2(n))
    fun hrs(n: Double) = "${num(n)} ${if (n == 1.0) "hr" else "hrs"}"

    // ------------------------------------------------------------ cycle
    private const val LATE = 21
    const val LONGEST_PERIOD = 14
    fun cycle(periods: List<Period>, set: Int?, today: String): CycleInfo {
        val l = periods.sortedBy { it.start }
        val last = l.lastOrNull()
        val gaps = l.zipWithNext { a, b -> Days.between(a.start, b.start) }.filter { it in 15..60 }
        val measured = if (gaps.isEmpty()) null else round(gaps.average()).toInt()
        val length = set ?: measured ?: 28
        val ran = l.filter { it.end != null }.map { Days.between(it.start, it.end!!) + 1 }.filter { it in 1..14 }
        val duration = if (ran.isEmpty()) 5 else round(ran.average()).toInt()
        var next: String? = null
        if (last != null) {
            next = Days.add(last.start, length)                         // a few days past is late, and says so; weeks past was probably never logged
            var n = 0
            if (Days.between(next, today) > LATE) while (next!! < today && n++ < 200) next = Days.add(next, length)
        }
        return CycleInfo(length, duration, last?.start, last?.takeIf { it.end == null }, next, last?.let { Days.between(it.start, today) + 1 }, next?.let { Days.between(today, it) }, measured != null)
    }
    private fun shownEnd(p: Period, all: List<Period>, duration: Int, today: String): String {
        if (p.end != null) return p.end
        val usual = Days.add(p.start, duration - 1)
        all.map { it.start }.filter { it > p.start }.minOrNull()?.let { return if (usual < it) usual else Days.add(it, -1) }
        if (today < p.start) return p.start
        return if (Days.between(p.start, today) < LONGEST_PERIOD) today else usual
    }
    fun periodOn(all: List<Period>, date: String, duration: Int, today: String) = all.firstOrNull { date >= it.start && date <= shownEnd(it, all, duration, today) }
    /** The period "it ended on this day" would close: the latest one that could still be going then. */
    fun endingOn(all: List<Period>, date: String) = all.filter { it.start <= date }.sortedByDescending { it.start }.firstOrNull()?.takeIf { Days.between(it.start, date) < LONGEST_PERIOD }
    /** True for a day that was logged, false for one that is only expected. */
    fun cycleDays(all: List<Period>, info: CycleInfo, today: String, from: String, to: String): Map<String, Boolean> {
        val days = HashMap<String, Boolean>()
        if (all.isEmpty()) return days
        var at = all.maxOf { it.start }
        var n = 0
        while (at <= to && n++ < 60) { for (i in 0 until info.duration) { val d = Days.add(at, i); if (d in from..to && d > today) days[d] = false }; at = Days.add(at, info.length) }
        for (p in all) { val end = shownEnd(p, all, info.duration, today); var d = p.start; while (d <= end) { if (d in from..to) days[d] = true; d = Days.add(d, 1) } }
        return days
    }

    // ------------------------------------------------------------ money
    fun perDay(b: Budget, date: String) = when (b.scope) { "day" -> b.amount; "week" -> b.amount / 7; else -> b.amount / Days.inMonth(date) }
    fun range(scope: String, today: String, weekStart: Int) = when (scope) {
        "day" -> DayRange(today, today, 1)
        "week" -> Days.weekFrom(today, weekStart).let { DayRange(it, Days.add(it, 6), 7) }
        else -> DayRange(Days.monthFrom(today), Days.monthTo(today), Days.inMonth(today))
    }
    fun spentIn(l: List<Spend>, r: DayRange) = l.filter { it.date in r.from..r.to }.sumOf { it.amount }
    fun elapsed(r: DayRange, today: String) = if (today < r.from) 0 else if (today > r.to) r.days else Days.between(r.from, today) + 1
    private val SUMS = Regex("""[+-]?[0-9]*\.?[0-9]+""")
    /** The keypad only adds up: every number typed, with its sign. */
    fun total(typed: String) = round2(SUMS.findAll(typed).sumOf { it.value.toDouble() })
    /** Grouped the way the phone groups numbers, in the digits the rest of the app uses. */
    fun money(n: Double, currency: String): String {
        val v = round2(n)
        val f = NumberFormat.getNumberInstance()
        if (f is DecimalFormat) f.decimalFormatSymbols = f.decimalFormatSymbols.apply { zeroDigit = '0' }
        f.minimumFractionDigits = if (v == floor(v)) 0 else 2
        f.maximumFractionDigits = f.minimumFractionDigits
        return currency + f.format(v)
    }

    // ------------------------------------------------------------ calendar, streak
    /** Six weeks around a month, 1 for January. */
    fun month(year: Int, month: Int, weekStart: Int): List<Cell> {
        val first = LocalDate.of(year, month, 1)
        val from = first.minusDays(((first.dayOfWeek.value % 7 - weekStart + 7) % 7).toLong())
        return List(42) { val d = from.plusDays(it.toLong()); Cell(Days.iso(d), d.dayOfMonth, d.monthValue == month && d.year == year) }
    }
    /** The run of days somebody showed up. One missed day in any seven is a day off, not a failure, and is not counted: the number is always days that really happened. */
    fun streak(active: List<String>, today: String): StreakInfo {
        val restEvery = 7
        val days = active.filter { it <= today }.toHashSet()
        val now = today in days
        val yesterday = Days.add(today, -1)
        var run = 0
        var rest: String? = null
        var at = if (now) today else yesterday
        while (true) {
            if (at in days) run++
            else { if (Days.add(at, -1) !in days || rest != null && Days.between(at, rest) < restEvery) break; rest = at }
            at = Days.add(at, -1)
        }
        var best = 0
        var row = 0
        var before: String? = null
        rest = null
        for (d in days.sorted()) {
            val gap = if (before == null) 0 else Days.between(before, d)
            val off = Days.add(d, -1)
            if (gap == 2 && (rest == null || Days.between(rest, off) >= restEvery)) { row++; rest = off } else if (gap == 1) row++ else { row = 1; rest = null }
            best = maxOf(best, row)
            before = d
        }
        return StreakInfo(run, maxOf(best, run), now, run > 0 && yesterday !in days && Days.add(today, -2) in days)
    }
}
