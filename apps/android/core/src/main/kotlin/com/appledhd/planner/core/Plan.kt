package com.appledhd.planner.core

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor

/** Something on a day with a start. Minutes since midnight. [tail]: the morning after of something that began the evening before. [guessed]: it has no end of its own. */
data class Block(val key: String, val task: PlanTask, val start: Int, val end: Int, val tail: Boolean, val guessed: Boolean, val lane: Int = 0, val lanes: Int = 1)
data class Gap(val start: Int, val end: Int)
data class Slot(val date: String, val time: String, val minutes: Int)
/** Times found for a piece of work, and the minutes that found no room. */
data class WorkPlan(val slots: List<Slot>, val short: Int)
/** The one thing to show first: "timing" the timer runs, "now" something is on, "pick" a good thing to do, "soon" wait for the next, "clear" all done, "free" nothing today. */
data class NowState(val kind: String, val task: PlanTask?, val until: Int?, val next: Block?, val others: Int)
/** A line of what is ahead on a day: a "block", something "due", or "free" time. */
data class Entry(val kind: String, val key: String, val at: Int, val end: Int, val block: Block?, val task: PlanTask?)

/** Time as room rather than as a list: what fills a day, what is left of it, what to do now, and where work towards a deadline could go. It only ever suggests. As src/lib/plan.ts. */
object Plan {
    /** Something with a start and no end is drawn, and planned around, as this long. */
    const val POINT = 30
    private const val PIECE = 60
    private const val LONGEST_PIECE = 90
    private const val SHORTEST_PIECE = 25
    private const val BREATHER = 15
    private const val QUARTER = 15
    private const val DAY = 1440

    // ------------------------------------------------------------ a day as blocks
    /** Everything on a day that has a start, side by side where it overlaps. */
    fun blocks(tasks: List<PlanTask>, date: String): List<Block> {
        val l = mutableListOf<Block>()
        fun put(t: PlanTask, start: Int, end: Int, tail: Boolean, guessed: Boolean) { l += Block("${t.id}|${t.date}${if (tail) "|tail" else ""}", t, start, end, tail, guessed) }
        for (t in Rules.on(tasks, date)) if (t.time != null && !t.due && Shape.daysOf(t) == 1) { val start = Shape.toMin(t.time); val length = Shape.length(t); put(t, start, minOf(DAY, start + (length ?: POINT)), false, length == null) }
        for (t in Rules.on(tasks, Days.add(date, -1))) if (Shape.overnight(t) && t.endTime != null && Shape.toMin(t.endTime) > 0) put(t, 0, Shape.toMin(t.endTime), true, false)
        l.sortWith(compareBy<Block> { it.start }.thenByDescending { it.end }.thenBy { it.task.createdAt })

        // A group is everything that touches, directly or through something else; it shares one set of columns.
        val all = mutableListOf<Block>()
        val group = mutableListOf<Block>()
        var until = -1
        fun close() { val lanes = (group.maxOfOrNull { it.lane } ?: 0) + 1; group.mapTo(all) { it.copy(lanes = lanes) }; group.clear() }
        for (b in l) {
            if (b.start >= until) { close(); until = -1 }
            val taken = group.filter { it.end > b.start }.map { it.lane }
            var lane = 0
            while (lane in taken) lane++
            group += b.copy(lane = lane)
            until = maxOf(until, b.end)
        }
        close()
        return all
    }
    /** What belongs to a day without a place in its hours: all day, several days, due by some time. */
    fun loose(tasks: List<PlanTask>, date: String) = Rules.on(tasks, date).filter { it.time == null || it.due || Shape.daysOf(it) > 1 }

    /** The free stretches of a day, from [from] on, of at least [least] minutes. */
    fun free(tasks: List<PlanTask>, date: String, s: Settings, from: Int = 0, least: Int = QUARTER): List<Gap> {
        val l = mutableListOf<Gap>()
        var at = maxOf(from, Shape.toMin(s.dayStart))
        val end = Shape.toMin(s.dayEnd)
        for (b in blocks(tasks, date)) { if (b.task.done) continue; if (b.start - at >= least) l += Gap(at, minOf(b.start, end)); at = maxOf(at, b.end) }
        if (end - at >= least) l += Gap(at, end)
        return l.filter { it.end - it.start >= least }
    }
    /** What else is going on at the time of this one. */
    fun overlapping(tasks: List<PlanTask>, probe: PlanTask): List<PlanTask> {
        val own = Rules.rowId(probe.id).first
        val mine = blocks(listOf(probe), probe.date).firstOrNull() ?: return emptyList()
        return blocks(tasks.filter { it.id != own }, probe.date).filter { !it.task.done && it.start < mine.end && it.end > mine.start }.map { it.task }
    }
    private fun up(n: Int) = ceil(n / QUARTER.toDouble()).toInt() * QUARTER
    private fun down(n: Int) = floor(n / QUARTER.toDouble()).toInt() * QUARTER
    /** The next stretch of free time long enough, from now on: its day and its time. */
    fun nextFree(tasks: List<PlanTask>, length: Int, s: Settings, now: Double, from: String? = null): Pair<String, String>? {
        val today = Days.iso(Days.moment(now))
        val first = if (from != null && from > today) from else today
        for (i in 0 until 21) {
            val date = Days.add(first, i)
            if (i > 0 && Days.dow(date) in s.restDays) continue
            for (g in free(tasks, date, s, if (date == today) Days.minuteOf(now) + 5 else 0)) { val start = up(g.start); if (g.end - start >= length) return date to Shape.toClock(start) }
        }
        return null
    }

    // ------------------------------------------------------------ work before a deadline
    /** Minutes of planned work on a day, whatever it is for. */
    fun plannedOn(tasks: List<PlanTask>, date: String) = tasks.filter { !it.done }.sumOf { t -> t.sessions.filter { it.date == date }.sumOf { it.minutes } }
    /** How much work is still to do on something due. */
    fun workLeft(t: PlanTask) = maxOf(0, (t.effort ?: 0) - maxOf(t.worked ?: 0, t.sessions.filter { it.done }.sumOf { it.minutes }))

    /**
     * Finds time for something due: pieces of about an hour, one a day from today, in time that is free, never more a day than was asked for, and nothing on a rest day.
     * The day it is due is kept in reserve and only used when the days before it are not enough. What found no room is said, not hidden.
     */
    fun work(tasks: List<PlanTask>, task: PlanTask, s: Settings, now: Double): WorkPlan {
        val today = Days.iso(Days.moment(now))
        var left = workLeft(task)
        if (!task.due || task.date < today || left == 0) return WorkPlan(emptyList(), left)
        // Its own unfinished sessions are being planned again, so they are not in the way.
        val around = tasks.map { t -> if (t.id == task.id) t.copy(sessions = t.sessions.filter { it.done }) else t }
        val slots = mutableListOf<Slot>()
        val days = generateSequence(today) { Days.add(it, 1) }.takeWhile { it <= task.date }.filter { Days.dow(it) !in s.restDays }.take(120).toList()
        val prefer = when (s.bestTime) { "morning" -> 540; "afternoon" -> 840; "evening" -> 1110; else -> 600 }

        fun place(date: String, length: Int): Int? {
            val mine = slots.filter { it.date == date }.mapIndexed { i, x -> task.copy(id = "-$i", due = false, sessions = emptyList(), date = date, time = x.time, endTime = Shape.toClock(Shape.toMin(x.time) + x.minutes)) }
            val dayEnd = if (date == task.date && task.time != null) minOf(Shape.toMin(s.dayEnd), Shape.toMin(task.time)) else Shape.toMin(s.dayEnd)
            val from = if (date == today) Days.minuteOf(now) + QUARTER else 0
            var best: Int? = null
            var cost = Int.MAX_VALUE
            for (g in free(around + mine, date, s, from)) {
                val end = minOf(g.end, dayEnd)
                val roomy = end - g.start >= length + 2 * BREATHER
                val first = up(g.start + if (roomy && g.start > Shape.toMin(s.dayStart) && g.start != from) BREATHER else 0)
                val last = down(end - length - if (roomy && end < dayEnd) BREATHER else 0)
                if (last < first) continue
                // Squeezed in against something else only when nowhere better is left.
                val at = maxOf(first, minOf(last, prefer))
                val here = abs(at - prefer) + if (roomy) 0 else 600
                if (here < cost) { best = at; cost = here }
            }
            return best
        }
        for (round in listOf(days.filter { it < task.date }, days)) {
            var found = true
            while (left > 0 && found) {
                found = false
                for (date in round) {
                    if (left <= 0) break
                    val room = s.dailyLimit - plannedOn(around, date) - slots.filter { it.date == date }.sumOf { it.minutes }
                    // The end of the work joins the piece before it rather than being a scrap of its own.
                    val want = if (left <= LONGEST_PIECE && left - PIECE < SHORTEST_PIECE) left else minOf(left, PIECE)
                    for (length in listOf(want, 45, SHORTEST_PIECE + 5)) {
                        if (length > want || length > room) continue
                        val at = place(date, length) ?: continue
                        slots += Slot(date, Shape.toClock(at), length); left -= length; found = true
                        break
                    }
                }
            }
        }
        return WorkPlan(slots.sortedWith(compareBy({ it.date }, { it.time })), left)
    }
    /** Due later, still open, with planned time that went by unused. */
    fun missed(tasks: List<PlanTask>, today: String, nowMin: Int, timer: WorkTimer? = null) = tasks.filter { t ->
        t.due && !t.done && t.date >= today && t.sessions.any { !it.done && timer?.taskId != "${t.id}#${it.id}" && (it.date < today || it.date == today && Shape.toMin(it.time) + it.minutes <= nowMin) }
    }

    // ------------------------------------------------------------ now
    private fun weight(cat: String) = when (cat) { "vimp" -> 0; "important" -> 1; else -> 2 }
    /** Choosing where to begin is the hardest part of a list, so the app offers one answer, and another when asked. [passed] holds the rows already waved away. */
    fun now(tasks: List<PlanTask>, today: String, nowMs: Double, timer: WorkTimer?, passed: Set<String>): NowState {
        val now = Days.minuteOf(nowMs)
        val list = Rules.on(tasks, today)
        val blocks = blocks(tasks, today).filter { !it.task.done }
        val next = blocks.firstOrNull { it.start > now }
        timer?.taskId?.let { id -> (Rules.on(tasks, timer.date ?: today).firstOrNull { it.id == id } ?: tasks.firstOrNull { it.id == Rules.rowId(id).first })?.let { return NowState("timing", it, next?.start, next, 0) } }

        val on = blocks.filter { it.start <= now && now < it.end && it.task.id !in passed }
        // Of two things at once, the one that needs doing, and of those the one that began last.
        val current = on.lastOrNull { !it.task.fixed } ?: on.lastOrNull()
        val soonest = if (next == null) Int.MAX_VALUE else next.start - now
        val candidates = list.filter { t -> Rules.open(t) && blocks.none { it.task.id == t.id && !it.tail && it.end > now } }.sortedWith(
            compareBy<PlanTask> { if (it.due || it.effort == null || it.effort <= soonest) 0 else 1 }.thenBy { if (it.order == 0.0) 999.0 else it.order }.thenBy { if (it.due) 0 else 1 }.thenBy { weight(it.cat) }.thenBy { it.time ?: "" }.thenBy { it.createdAt })
        val open = candidates.filter { it.id !in passed }

        if (current != null) return NowState("now", current.task, current.end, next, if (current.task.fixed) 0 else open.size)
        // With ten minutes left before something, starting anything else only makes it late.
        if (open.isNotEmpty() && soonest > 10) return NowState("pick", open[0], next?.start, next, candidates.size - 1)
        if (next != null) return NowState("soon", next.task, next.start, next, open.size)
        return if (candidates.isNotEmpty()) NowState("pick", candidates[0], null, null, 0) else NowState(if (list.isNotEmpty()) "clear" else "free", null, null, null, 0)
    }
    /** What is ahead on a day, in order, with the free time between written out. */
    fun agenda(tasks: List<PlanTask>, date: String, s: Settings, from: Int): List<Entry> {
        val l = blocks(tasks, date).filter { !it.task.done && !it.tail && it.end > from }.map { Entry("block", it.key, it.start, it.end, it, it.task) } +
            Rules.on(tasks, date).filter { it.due && it.time != null && !it.done && it.session == null }.map { Entry("due", "due|${it.id}", Shape.toMin(it.time!!), Shape.toMin(it.time), null, it) }
        val free = if (l.isEmpty()) emptyList() else free(tasks, date, s, from, POINT).map { Entry("free", "free|${it.start}", it.start, it.end, null, null) }
        return (l + free).sortedWith(compareBy({ it.at }, { if (it.kind == "free") 1 else 0 }))
    }
    /** A class or a meeting that is over. Nobody ticks it, so the clock says when it is behind you. */
    fun goneBy(t: PlanTask, date: String, today: String, nowMin: Int) = t.fixed && t.time != null && Shape.daysOf(t) == 1 && (date < today || date == today && Shape.toMin(t.time) + (Shape.length(t) ?: POINT) <= nowMin)

    // ------------------------------------------------------------ guesses
    /** How guesses compare with what things really took: 1.5 means half as long again. Null until a few finished, timed things can say anything at all. */
    fun guessFactor(tasks: List<PlanTask>): Double? {
        val l = tasks.filter { it.done && (it.worked ?: 0) >= 5 && (it.effort ?: Shape.length(it) ?: 0) >= 5 }.map { it.worked!! / (it.effort ?: Shape.length(it))!!.toDouble() }.sorted()
        return if (l.size < 3) null else round(l[l.size / 2] * 10) / 10
    }
    /** How long to run the timer for: what is planned, or a short start when nothing says. With steps to go through, one round at a time is enough. */
    fun timerLength(t: PlanTask): Int { val planned = Shape.length(t) ?: (if (t.due) null else t.effort) ?: return 25; return maxOf(5, minOf(if (Rules.nextStep(t) == null) 90 else 25, planned)) }
}
