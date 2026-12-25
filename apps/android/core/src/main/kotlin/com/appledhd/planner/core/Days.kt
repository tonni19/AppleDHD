package com.appledhd.planner.core

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeParseException
import java.time.temporal.ChronoUnit

/** Days are kept as "2026-12-25": they sort as words, and no time zone can move them. */
object Days {
    val MONTHS = listOf("january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december")
    val SHORT = listOf("sun", "mon", "tue", "wed", "thu", "fri", "sat")
    val LONG = listOf("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")
    private val SHAPE = Regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$")

    /** Two digits, whatever numerals the phone is set to. */
    fun two(n: Int) = n.toString().padStart(2, '0')
    fun iso(d: LocalDate) = "${d.year.toString().padStart(4, '0')}-${two(d.monthValue)}-${two(d.dayOfMonth)}"
    fun iso(d: LocalDateTime) = iso(d.toLocalDate())
    fun today() = iso(moment(now()))
    fun of(s: String): LocalDate = LocalDate.of(s.substring(0, 4).toInt(), s.substring(5, 7).toInt(), s.substring(8, 10).toInt())
    fun isDay(s: String?): Boolean {
        if (s == null || !SHAPE.matches(s)) return false
        return try { LocalDate.parse(s).year > 0 } catch (_: DateTimeParseException) { false }
    }

    fun add(s: String, n: Int) = iso(of(s).plusDays(n.toLong()))
    /** Whole days from a to b; less than zero when b is earlier. */
    fun between(a: String, b: String) = ChronoUnit.DAYS.between(of(a), of(b)).toInt()
    fun pretty(s: String) = of(s).let { "${it.dayOfMonth} ${MONTHS[it.monthValue - 1].take(3)}" }
    fun prettyFull(s: String) = "${pretty(s)} ${of(s).year}"
    fun clock(t: String): String { val h = t.take(2).toInt(); return "${if (h % 12 == 0) 12 else h % 12}:${t.substring(3, 5)} ${if (h < 12) "AM" else "PM"}" }

    /** "45 min", "1 hr", "2 hr 30". */
    fun howLong(minutes: Double): String { val m = maxOf(0.0, round(minutes)).toInt(); return if (m < 60) "$m min" else if (m % 60 == 0) "${m / 60} hr" else "${m / 60} hr ${m % 60}" }
    fun howLong(minutes: Int) = howLong(minutes.toDouble())
    /** "3:00 – 4:30 PM", saying AM or PM twice only when they differ. */
    fun timeRange(from: String, to: String): String { val a = clock(from); val b = clock(to); return "${if (a.takeLast(2) == b.takeLast(2)) a.dropLast(3) else a} – $b" }
    /** The weekday, 0 for Sunday. */
    fun dow(s: String) = of(s).dayOfWeek.value % 7
    /** The minute of the day a moment falls in, on this device. */
    fun minuteOf(ms: Double) = moment(ms).let { it.hour * 60 + it.minute }

    fun relative(s: String, today: String) = when (between(today, s)) { 0 -> "today"; 1 -> "tomorrow"; -1 -> "yesterday"; else -> pretty(s) }
    /** "today", or the name of the weekday: a day by the word people use for it. */
    fun word(s: String, today: String) = if (between(today, s) in -1..1) relative(s, today) else LONG[dow(s)]

    fun weekNames(weekStart: Int) = SHORT.drop(weekStart) + SHORT.take(weekStart)
    fun weekFrom(s: String, weekStart: Int) = add(s, -((dow(s) - weekStart + 7) % 7))
    fun monthFrom(s: String) = s.take(8) + "01"
    fun monthTo(s: String) = s.take(8) + two(inMonth(s))
    fun inMonth(s: String) = of(s).lengthOfMonth()

    /** The moment a day and a time stand for on this device, as the milliseconds every AppleDHD counts in. A whole day begins at midnight. */
    fun at(date: String, time: String?): Double {
        val clock = if (time == null) LocalTime.MIDNIGHT else LocalTime.of(time.take(2).toInt(), time.substring(3, 5).toInt())
        return LocalDateTime.of(of(date), clock).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli().toDouble()       // the hour the clocks skip in spring becomes the next one
    }
    fun moment(ms: Double): LocalDateTime = LocalDateTime.ofInstant(Instant.ofEpochMilli(ms.toLong()), ZoneId.systemDefault())
    /** The clock on the wall. Tests put their own there. */
    var clock: () -> Double = { System.currentTimeMillis().toDouble() }
    fun now() = clock()

    fun dueIn(date: String, time: String?, now: Double, today: String): String {
        if (time != null) return countdown(at(date, time), now)
        val days = between(today, date)
        return if (days <= 0) "today" else if (days == 1) "1 day left" else "$days days left"
    }
    fun countdown(at: Double, now: Double): String {
        val mins = round((at - now) / 60000).toInt()
        if (mins <= 0) return "now"
        if (mins < 60) return if (mins == 1) "1 min left" else "$mins mins left"
        val hours = mins / 60
        if (hours < 24) return if (hours == 1) "1 hr left" else "$hours hrs left"
        val days = hours / 24
        return if (days == 1) "1 day left" else "$days days left"
    }
}
