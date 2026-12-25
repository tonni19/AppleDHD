package com.appledhd.planner.core

import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.math.floor

/** Reading and writing the planner. Whatever version saved it is understood, and a damaged record is dropped on its own instead of taking the rest with it. As src/lib/persist.ts. */
object Saved {
    const val VERSION = 3
    fun newId() = UUID.randomUUID().toString().replace("-", "").take(16)

    // ------------------------------------------------------------ reading, forgiving
    @Suppress("UNCHECKED_CAST") private fun rec(n: Any?) = n as? Map<String, Any?> ?: emptyMap()
    private fun arr(n: Any?) = n as? List<*> ?: emptyList<Any?>()
    private fun text(n: Any?) = n as? String
    private fun bool(n: Any?, or: Boolean = false) = n as? Boolean ?: or
    private val LEADING = Regex("""^\s*[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?""")
    private fun num(n: Any?, or: Double = 0.0) = n as? Double ?: text(n)?.let { LEADING.find(it) }?.value?.trim()?.toDoubleOrNull() ?: or
    private fun id(n: Any?) = text(n)?.takeIf { it != "" } ?: (n as? Double)?.let(Json::number) ?: newId()
    private fun day(n: Any?) = text(n)?.takeIf(Days::isDay)
    private fun daysIn(n: Any?) = arr(n).mapNotNull(::day)
    private fun <T : Any> all(n: Any?, make: (Map<String, Any?>, Int) -> T?) = arr(n).mapIndexedNotNull { i, x -> make(rec(x), i) }
    private fun whole(n: Double) = round(n).coerceIn(Int.MIN_VALUE.toDouble(), Int.MAX_VALUE.toDouble()).toInt()
    private val TIME = Regex("^([01][0-9]|2[0-3]):[0-5][0-9]")
    private fun clock(n: Any?) = text(n)?.let { TIME.find(it)?.value }
    private fun weekdays(n: Any?) = arr(n).filterIsInstance<Double>().filter { it in 0.0..6.0 && it == floor(it) }.map { it.toInt() }.distinct().sorted()
    /** Minutes that make sense, or nothing. */
    private fun minutes(n: Any?, most: Int) = whole(num(n)).takeIf { it > 0 }?.coerceAtMost(most)
    private fun words(n: Any?) = text(n)?.trim()?.takeIf { it != "" }

    private fun toStep(o: Map<String, Any?>) = words(o["text"])?.let { Step(id(o["id"]), it, day(o["doneOn"])) }
    private fun toSession(o: Map<String, Any?>): Session? { return Session(id(o["id"]), day(o["date"]) ?: return null, clock(o["time"]) ?: return null, minutes(o["minutes"], 1440) ?: return null, bool(o["done"])) }
    private fun toTask(o: Map<String, Any?>): PlanTask? {
        val date = day(o["date"]) ?: return null
        val title = words(o["title"]) ?: return null
        val order = rec(o["dayOrder"]).filter { Days.isDay(it.key) && it.value is Double }.mapValues { it.value as Double }
        val r = rec(o["repeat"])
        return Shape.settle(PlanTask(
            id = id(o["id"]), title = title, cat = text(o["cat"]) ?: "mild", date = date, time = clock(o["time"]), endDate = day(o["endDate"]), endTime = clock(o["endTime"]), done = bool(o["done"]), note = text(o["note"])?.takeIf { it != "" },
            remind = if (o["remind"] == null) null else whole(num(o["remind"])), repeat = text(r["every"])?.takeIf { it in listOf("day", "week", "month") }?.let { Repeat(it, day(r["until"]), weekdays(r["days"])) },
            due = bool(o["due"]), effort = minutes(o["effort"], 60000), worked = minutes(o["worked"], 60000), fixed = bool(o["fixed"]), someday = bool(o["someday"]), steps = all(o["steps"]) { s, _ -> toStep(s) }, sessions = all(o["sessions"]) { s, _ -> toSession(s) },
            doneDates = daysIn(o["doneDates"]), skipDates = daysIn(o["skipDates"]), order = num(o["order"]), dayOrder = order.ifEmpty { null }, createdAt = num(o["createdAt"], Days.now()),
        ))
    }
    /** Before version 3 every new task was numbered as it was added, so a day never went by time. A day arranged by hand was numbered from 0; those keep their order. */
    private fun settle(l: List<PlanTask>): List<PlanTask> {
        val many = l.groupBy { it.date }.filterValues { g -> g.size > 1 && g.any { it.order == 0.0 } && g.any { it.order > 0 } }.keys
        return l.map { t -> if (t.date !in many) t.copy(order = 0.0) else if (t.repeat == null) t.copy(order = t.order + 1) else t.copy(order = 0.0, dayOrder = mapOf(t.date to t.order + 1)) }
    }
    private fun toGoal(o: Map<String, Any?>): Goal? {
        val name = words(o["name"]) ?: return null
        val perDay = maxOf(0.25, num(o["perDay"], 1.0))
        val log = LinkedHashMap<String, Double>()
        for (d in daysIn(o["ticks"])) log[d] = perDay
        for ((d, h) in rec(o["log"])) if (Days.isDay(d)) log[d] = maxOf(0.0, num(h))
        return Goal(id(o["id"]), name, perDay, maxOf(1, whole(num(o["targetD"], 1.0))), day(o["startDate"]) ?: log.keys.minOrNull() ?: "", log, bool(o["archived"]), num(o["createdAt"], Days.now()))
    }
    private fun toPeriod(o: Map<String, Any?>) = day(o["start"])?.let { Period(id(o["id"]), it, day(o["end"])) }
    private fun toSpend(o: Map<String, Any?>): Spend? { val d = day(o["date"]) ?: return null; val a = num(o["amount"]); return if (a == 0.0) null else Spend(id(o["id"]), d, a, text(o["label"])?.takeIf { it != "" }) }
    private fun toBudgetNote(o: Map<String, Any?>) = words(o["text"])?.let { BudgetNote(id(o["id"]), day(o["date"]) ?: "", it, bool(o["done"])) }
    private fun toNote(o: Map<String, Any?>): Note? {
        val title = words(o["title"])
        val text = text(o["text"]) ?: ""
        val stickies = all(o["stickies"]) { s, i -> Sticky(id(s["id"]), text(s["text"]) ?: "", maxOf(0, whole(num(s["color"], i.toDouble()))), num(s["order"], i.toDouble())) }
        if (title == null && text == "" && stickies.isEmpty()) return null
        val (clean, marked) = Lines.fromOldMarks(text)
        val numbers = arr(o["checked"]).filterIsInstance<Double>().map(::whole)
        val labels = arr(o["checked"]).filterIsInstance<String>()
        return Note(id(o["id"]), title ?: "untitled note", if (text(o["kind"]) == "board") "board" else "page", maxOf(0, whole(num(o["color"]))), clean, if (numbers.isNotEmpty()) numbers else if (labels.isNotEmpty()) Lines.fromLabels(clean, labels) else marked, stickies.sortedBy { it.order }, num(o["updatedAt"], Days.now()))
    }
    private fun toSettings(o: Map<String, Any?>, oldCycle: Int?): Settings {
        val d = Settings()
        fun flags(name: String, or: (String) -> Boolean) = Settings.KEYS.associateWith { bool(rec(o[name])[it], or(it)) }
        // The planned part of the day has to be at least three hours long, and end after it starts.
        val from = clock(o["dayStart"]) ?: d.dayStart
        val to = clock(o["dayEnd"]) ?: d.dayEnd
        val fits = to.take(2).toInt() - from.take(2).toInt() >= 3
        return Settings(
            currency = text(o["currency"])?.takeIf { it != "" } ?: d.currency, weekStart = weekdays(listOf(o["weekStart"])).firstOrNull() ?: 0,
            upcomingDays = whole(num(o["upcomingDays"], d.upcomingDays.toDouble())).coerceIn(7, 60), cardOpacity = num(o["cardOpacity"], d.cardOpacity).coerceIn(0.4, 1.0), artworkEnabled = bool(o["artworkEnabled"], true),
            sections = flags("sections") { true }, collapsed = flags("collapsed") { d.collapsed.getValue(it) }, haptics = bool(o["haptics"], true), notifications = bool(o["notifications"], true),
            cycleLength = if (o["cycleLength"] == null) oldCycle else whole(num(o["cycleLength"], 28.0)).coerceIn(15, 60), pinnedNote = text(o["pinnedNote"]), guideSeen = bool(o["guideSeen"]), streak = bool(o["streak"], true),
            look = text(o["look"])?.takeIf { it == "matcha" || it == "blueberry" } ?: "peach", dayStart = if (fits) from else d.dayStart, dayEnd = if (fits) to else d.dayEnd, dailyLimit = whole(num(o["dailyLimit"], d.dailyLimit.toDouble())).coerceIn(30, 720),
            restDays = weekdays(o["restDays"]).take(6),                 // a week of nothing but rest days would leave nowhere to plan anything
            bestTime = text(o["bestTime"])?.takeIf { it in listOf("morning", "afternoon", "evening") }, remindBy = if ("remindBy" !in o) d.remindBy else if (o["remindBy"] == null) null else maxOf(0, whole(num(o["remindBy"], 10.0))),
            tabs = (arr(o["tabs"]).filterIsInstance<String>().filter { it in Settings.PICKABLE } + d.tabs).distinct().take(2), wrapped = day(o["wrapped"]), slimSide = bool(o["slimSide"]), showKeys = bool(o["showKeys"]),
        )
    }
    private fun seasoned(days: Iterable<String>) = days.distinct().sorted().takeLast(800)
    /** The streak of a planner from before streaks: only days its own records can vouch for. */
    private fun worked(body: Map<String, Any?>): List<String> {
        val today = Days.today()
        val l = mutableListOf<String>()
        fun made(ms: Any?) { if (ms is Double && ms > 0) l += Days.iso(Days.moment(ms)) }
        for (g in arr(body["goals"])) for ((d, h) in rec(rec(g)["log"])) if (Days.isDay(d) && num(h) > 0) l += d
        for (s in arr(body["spends"])) day(rec(s)["date"])?.let { l += it }
        for (t in arr(body["tasks"])) { l += daysIn(rec(t)["doneDates"]); made(rec(t)["createdAt"]) }
        for (n in arr(body["lists"])) made(rec(n)["updatedAt"])
        return seasoned(l.filter { it <= today })
    }

    private fun body(raw: Any?): Map<String, Any?> { val root = rec(raw); return if (root["v"] is Double) rec(root["data"]) else root }
    private fun toTimer(o: Map<String, Any?>, goals: List<Goal>, tasks: List<PlanTask>): WorkTimer? {
        val at = num(o["startedAt"])
        if (at <= 0) return null
        val planned = minutes(o["minutes"], 480)
        text(o["goalId"])?.let { g -> if (goals.any { it.id == g }) return WorkTimer(g, null, null, planned, at) }
        val d = day(o["date"]) ?: return null
        return text(o["taskId"])?.takeIf { t -> tasks.any { it.id == t.substringBefore('#') } }?.let { WorkTimer(null, it, d, planned, at) }
    }
    fun migrate(raw: Any?): Planner {
        val body = body(raw)
        val old = rec(body["period"])
        val tasks = all(body["tasks"]) { o, _ -> toTask(o) }
        val goals = all(body["goals"]) { o, _ -> toGoal(o) }
        val b = rec(body["budget"])
        return Planner(
            tasks = if (num(rec(raw)["v"], 1.0) < 3) settle(tasks) else tasks, goals = goals, periods = all(body["periods"]) { o, _ -> toPeriod(o) }.ifEmpty { listOfNotNull(toPeriod(old)) }.sortedBy { it.start },
            budget = Budget(text(b["scope"])?.takeIf { it == "day" || it == "month" } ?: "week", maxOf(0.0, num(b["amount"])), maxOf(0.0, num(b["saving"]))), spends = all(body["spends"]) { o, _ -> toSpend(o) },
            budgetNotes = all(body["budgetNotes"] ?: body["notes"]) { o, _ -> toBudgetNote(o) }, lists = all(body["lists"]) { o, _ -> toNote(o) }, activeDays = if (body["activeDays"] is List<*>) seasoned(daysIn(body["activeDays"])) else worked(body),
            settings = toSettings(rec(body["settings"]), if ("cycle" in old) whole(num(old["cycle"], 28.0)).coerceIn(15, 60) else null), timer = toTimer(rec(body["timer"]), goals, tasks),
        )
    }
    /** [migrate] forgives anything, which is wrong for a file picked by mistake: it would "restore" as an empty planner over the real one. */
    private fun isPlanner(raw: Any?): Boolean { val b = body(raw); return b["tasks"] is List<*> && listOf("goals", "budget", "lists", "settings", "spends").any { it in b } }
    /** The planner in a text, or null when it is not one. */
    fun read(text: String): Planner? { val n = try { Json.read(text) } catch (_: Json.Bad) { return null }; return if (isPlanner(n)) migrate(n) else null }

    // ------------------------------------------------------------ writing
    fun write(d: Planner, backup: Boolean = false) = Json.write(buildMap {
        put("v", VERSION)
        if (backup) { put("app", "appledhd"); put("exportedAt", Instant.now().truncatedTo(ChronoUnit.MILLIS).toString()) }
        put("data", tree(d))
    }, backup)
    /** Every field in a fixed order; the ones that say nothing are left out. */
    private fun of(vararg fields: Pair<String, Any?>) = LinkedHashMap<String, Any?>().apply { for ((k, v) in fields) if (v !== Skip) put(k, v) }
    private object Skip
    private fun maybe(v: Any?) = v ?: Skip
    private fun yes(v: Boolean): Any = if (v) true else Skip
    internal fun tree(d: Planner) = of(
        "tasks" to d.tasks.map { t -> of(
            "id" to t.id, "title" to t.title, "cat" to t.cat, "date" to t.date, "time" to t.time, "endDate" to maybe(t.endDate), "endTime" to maybe(t.endTime), "due" to yes(t.due), "effort" to maybe(t.effort), "worked" to maybe(t.worked), "fixed" to yes(t.fixed), "someday" to yes(t.someday),
            "steps" to maybe(t.steps.ifEmpty { null }?.map { of("id" to it.id, "text" to it.text, "doneOn" to it.doneOn) }), "sessions" to maybe(t.sessions.ifEmpty { null }?.map { of("id" to it.id, "date" to it.date, "time" to it.time, "minutes" to it.minutes, "done" to it.done) }),
            "done" to t.done, "note" to maybe(t.note), "remind" to t.remind, "repeat" to t.repeat?.let { of("every" to it.every, "until" to it.until, "days" to maybe(it.days)) },
            "doneDates" to t.doneDates, "skipDates" to t.skipDates, "order" to t.order, "dayOrder" to maybe(t.dayOrder), "createdAt" to t.createdAt) },
        "goals" to d.goals.map { of("id" to it.id, "name" to it.name, "perDay" to it.perDay, "targetD" to it.targetD, "startDate" to it.startDate, "log" to it.log, "archived" to yes(it.archived), "createdAt" to it.createdAt) },
        "periods" to d.periods.map { of("id" to it.id, "start" to it.start, "end" to it.end) },
        "budget" to of("scope" to d.budget.scope, "amount" to d.budget.amount, "saving" to d.budget.saving),
        "spends" to d.spends.map { of("id" to it.id, "date" to it.date, "amount" to it.amount, "label" to maybe(it.label)) },
        "budgetNotes" to d.budgetNotes.map { of("id" to it.id, "date" to it.date, "text" to it.text, "done" to it.done) },
        "lists" to d.lists.map { n -> of("id" to n.id, "title" to n.title, "kind" to n.kind, "color" to n.color, "text" to n.text, "checked" to n.checked, "stickies" to n.stickies.map { of("id" to it.id, "text" to it.text, "color" to it.color, "order" to it.order) }, "updatedAt" to n.updatedAt) },
        "activeDays" to d.activeDays,
        "settings" to d.settings.let { c -> of(
            "look" to c.look, "currency" to c.currency, "weekStart" to c.weekStart, "upcomingDays" to c.upcomingDays, "cardOpacity" to c.cardOpacity, "artworkUrl" to c.artworkUrl, "artworkEnabled" to c.artworkEnabled, "sections" to c.sections, "collapsed" to c.collapsed,
            "haptics" to c.haptics, "notifications" to c.notifications, "cycleLength" to c.cycleLength, "pinnedNote" to c.pinnedNote, "guideSeen" to c.guideSeen, "streak" to c.streak,
            "dayStart" to c.dayStart, "dayEnd" to c.dayEnd, "dailyLimit" to c.dailyLimit, "restDays" to c.restDays, "bestTime" to c.bestTime, "remindBy" to c.remindBy, "tabs" to c.tabs, "wrapped" to c.wrapped, "slimSide" to c.slimSide, "showKeys" to c.showKeys) },
        "timer" to d.timer?.let { of("goalId" to it.goalId, "taskId" to it.taskId, "date" to it.date, "minutes" to it.minutes, "startedAt" to it.startedAt) },
    )
}
