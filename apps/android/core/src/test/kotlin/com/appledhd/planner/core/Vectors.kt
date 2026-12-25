package com.appledhd.planner.core

import java.io.File
import kotlin.system.exitProcess

// Every rule of the planner, asked the same questions as the website and held to the same answers. Made by apps/spec/make.ts.

private typealias Obj = Map<String, Any?>
@Suppress("UNCHECKED_CAST") private fun Any?.obj() = this as Obj
private fun Any?.list() = this as List<Any?>
private fun Any?.s() = this as String
private fun Any?.q() = this as String?
private fun Any?.n() = this as Double
private fun Any?.i() = (this as Double).toInt()
private fun Any?.b() = this as Boolean? ?: false
private fun Any?.ints() = list().map { it.i() }
private fun Any?.ms() = s().let { Days.at(it.take(10), it.substring(11)) }
private fun local(ms: Double) = Days.moment(ms).let { "${Days.iso(it)}T${Days.two(it.hour)}:${Days.two(it.minute)}" }

private fun with(key: String, n: Any?) = Saved.migrate(mapOf("v" to 3.0, "data" to mapOf(key to n, "activeDays" to emptyList<Any>())))
private fun tasks(n: Any?) = with("tasks", n).tasks
private fun periods(n: Any?) = with("periods", n).periods
private fun planner(n: Any?) = Saved.migrate(mapOf("v" to 3.0, "data" to n))
private fun brief(l: List<PlanTask>) = l.map { listOf(it.id, it.date, it.done) }
private fun step(s: Any?) = s.obj().let { Step(it["id"].s(), it["text"].s(), it["doneOn"].q()) }
private fun session(s: Any?) = s.obj().let { Session(it["id"].s(), it["date"].s(), it["time"].s(), it["minutes"].i(), it["done"].b()) }
private fun repeat(n: Any?) = n.obj().let { r -> Repeat(r["every"].s(), r["until"].q(), r["days"]?.ints()) }
private fun repeatTree(r: Repeat) = buildMap<String, Any?> { put("every", r.every); put("until", r.until); r.days?.let { put("days", it) } }
private fun way(n: Any?) = n.obj().let { Settings(dayStart = it["dayStart"].s(), dayEnd = it["dayEnd"].s(), dailyLimit = it["dailyLimit"].i(), restDays = it["restDays"].ints(), bestTime = it["bestTime"].q()) }
private fun draft(n: Any?) = n.obj().let { o ->
    Draft(title = o["title"].s(), cat = o["cat"].s(), date = o["date"].s(), time = o["time"].q(), note = o["note"].s(), remind = o["remind"]?.i(), repeat = o["repeat"]?.let(::repeat), endDate = o["endDate"].q(), endTime = o["endTime"].q(),
        due = o["due"].b(), effort = o["effort"]?.i(), fixed = o["fixed"].b(), someday = o["someday"].b(), steps = o["steps"].list().map(::step), only = o["only"].q())
}
/** What would be saved, without the moments that differ from run to run. */
private fun plain(d: Planner, local: Boolean = false): Obj {
    val data = Json.read(Saved.write(d)).obj()["data"].obj().toMutableMap()
    for ((k, at) in listOf("tasks" to "createdAt", "goals" to "createdAt", "lists" to "updatedAt")) data[k] = data[k].list().map { it.obj() + (at to 0.0) }
    if (local) data["timer"]?.let { data["timer"] = it.obj() + ("startedAt" to local(it.obj()["startedAt"].n())) }
    return data
}
private fun run(from: Planner, ops: Any?) = ops.list().fold(from) { d, op -> act(d, op.list()) }

private fun ask(f: String, a: List<Any?>): Any? = when (f) {
    "addDays" -> Days.add(a[0].s(), a[1].i())
    "daysBetween" -> Days.between(a[0].s(), a[1].s())
    "isISO" -> Days.isDay(a[0].s())
    "pretty" -> Days.pretty(a[0].s())
    "prettyFull" -> Days.prettyFull(a[0].s())
    "hhmm" -> Days.clock(a[0].s())
    "relativeDay" -> Days.relative(a[0].s(), a[1].s())
    "startOfWeek" -> Days.weekFrom(a[0].s(), a[1].i())
    "dueIn" -> Days.dueIn(a[0].s(), a[1].q(), a[2].ms(), a[3].s())
    "tasksForDate" -> brief(Rules.on(tasks(a[0]), a[1].s()))
    "openFirst" -> brief(Rules.openFirst(Rules.on(tasks(a[0]), a[1].s())))
    "occurrencesInRange" -> Rules.inRange(tasks(a[0]), a[1].s(), a[2].s()).mapValues { brief(it.value) }
    "upcomingTasks" -> brief(Rules.upcoming(tasks(a[0]), a[1].ms(), a[2].i()))
    "slippedTasks" -> brief(Rules.slipped(tasks(a[0]), a[1].s()))
    "leadTask" -> Rules.lead(Rules.on(tasks(a[0]), a[1].s()))?.id
    "upcomingReminders" -> Rules.reminders(tasks(a[0]), a[1].ms(), a[2].i()).map { listOf(it.key, it.taskId, it.date, it.title, it.body, local(it.at)) }
    "goalStats" -> Rules.stats(with("goals", listOf(a[0])).goals[0].copy(startDate = a[0].obj()["startDate"].s()), a[1].s()).let { mapOf("daysDone" to it.daysDone, "hoursDone" to it.hoursDone, "targetHours" to it.targetHours, "pct" to it.pct, "todayHours" to it.todayHours, "finishBy" to it.finishBy, "expectedByNow" to it.expectedByNow, "complete" to it.complete, "paceFromHere" to it.paceFromHere) }
    "cycleInfo" -> Rules.cycle(periods(a[0]), a[1]?.i(), a[2].s()).let { mapOf("length" to it.length, "duration" to it.duration, "lastStart" to it.lastStart, "ongoing" to it.ongoing?.id, "nextStart" to it.nextStart, "dayOfCycle" to it.dayOfCycle, "daysUntilNext" to it.daysUntilNext, "estimated" to it.estimated) }
    "cycleDayMap" -> periods(a[0]).let { p -> Rules.cycleDays(p, Rules.cycle(p, a[1]?.i(), a[2].s()), a[2].s(), a[3].s(), a[4].s()).mapValues { if (it.value) "logged" else "predicted" } }
    "periodEndingOn" -> Rules.endingOn(periods(a[0]), a[1].s())?.id
    "perDayBudget" -> Rules.perDay(with("budget", a[0]).budget, a[1].s())
    "scopeRange" -> Rules.range(a[0].s(), a[1].s(), a[2].i()).let { listOf(it.from, it.to, it.days, Rules.elapsed(it, a[1].s())) }
    "calcTotal" -> Rules.total(a[0].s())
    "monthGrid" -> Rules.month(a[0].i(), a[1].i() + 1, a[2].i()).map { listOf(it.key, it.inMonth) }
    "streakInfo" -> Rules.streak(a[0].list().map { it.s() }, a[1].s()).let { listOf(it.current, it.best, it.activeToday, it.rested) }
    "parseLines" -> Lines.of(a[0].s(), a[1].ints()).map { listOf(it.item, it.checked, it.label) }
    "removeChecked" -> mapOf("text" to Lines.withoutTicked(a[0].s(), a[1].ints()), "checked" to emptyList<Int>())
    "appendItem" -> Lines.append(a[0].s(), a[1].s())
    "moveLine" -> Lines.move(a[0].s(), a[1].i(), a[2].i())
    "moveChecked" -> Lines.moveTicks(a[0].ints(), a[1].i(), a[2].i())
    "realign" -> Lines.realign(a[0].s(), a[1].s(), a[2].ints())
    "stripLegacyMarkup" -> Lines.fromOldMarks(a[0].s()).let { mapOf("text" to it.first, "checked" to it.second) }
    "checkedFromLabels" -> Lines.fromLabels(a[0].s(), a[1].list().map { it.s() })
    "readQuickAdd" -> Words.read(a[0].s(), a[1].s()).let { mapOf("title" to it.title, "date" to it.date, "time" to it.time, "cat" to it.cat, "repeat" to it.repeat?.let(::repeatTree), "endDate" to it.endDate, "endTime" to it.endTime, "due" to it.due, "effort" to it.effort, "someday" to it.someday, "found" to it.found) }
    "syncFlat" -> Sync.flatten(planner(a[0]))
    "syncJoin" -> Sync.tree(Sync.join(a[0].s(), planner(a[1])))
    "syncStamp" -> Sync.tree(Sync.stamp(Sync.state(a[0])!!, Sync.flatten(planner(a[1])), Sync.flatten(planner(a[2])), a[3].n()))
    "syncMerge" -> Sync.tree(Sync.merge(Sync.state(a[0])!!, Sync.entries(a[1])))
    "syncBuild" -> plain(Sync.build(Sync.entries(a[0]), planner(a[1])))
    "migrate" -> plain(Saved.migrate(a[0]))
    "run" -> plain(run(planner(a[0]), a[1]), true)
    "undo" -> { val before = planner(a[0]); val after = run(before, a[1]); plain(Undo.revert(run(after, a[2]), before, after)) }
    "howLong" -> Days.howLong(a[0].n())
    "timeRange" -> Days.timeRange(a[0].s(), a[1].s())
    "toClock" -> Shape.toClock(a[0].n())
    "settle" -> plain(with("tasks", listOf(a[0])))["tasks"].list()[0]
    "somedayTasks" -> brief(Rules.someDay(tasks(a[0])))
    "blocksOn" -> Plan.blocks(tasks(a[0]), a[1].s()).map { listOf(it.key, it.start, it.end, it.tail, it.guessed, it.lane, it.lanes) }
    "loose" -> brief(Plan.loose(tasks(a[0]), a[1].s()))
    "whenOf" -> Rules.on(tasks(a[0]), a[1].s()).map { listOf(it.id, Say.whenIs(it, a[1].s()), Say.dates(it, "2026-12-25"), Rules.nextStep(it)?.id, Rules.open(it), Rules.routine(it), Rules.lastDay(it), Plan.timerLength(it), Plan.goneBy(it, a[1].s(), "2026-12-25", 700)) }
    "freeOn" -> Plan.free(tasks(a[0]), a[1].s(), way(a[2]), a[3].i(), a[4].i()).map { listOf(it.start, it.end) }
    "agendaOn" -> Plan.agenda(tasks(a[0]), a[1].s(), way(a[2]), a[3].i()).map { listOf(it.kind, it.key, it.at) }
    "plannedOn" -> Plan.plannedOn(tasks(a[0]), a[1].s())
    "nowState" -> { val timer = a[3]?.obj()?.let { WorkTimer(null, it["taskId"].s(), it["date"].s(), it["minutes"].i(), 1.0) }; Plan.now(tasks(a[0]), a[1].s(), a[2].ms(), timer, a[4].list().map { it.s() }.toSet()).let { listOf(it.kind, it.task?.id, it.task?.date, it.until, it.next?.key, it.others) } }
    "missedWork" -> Plan.missed(tasks(a[0]), a[1].s(), a[2].i()).map { it.id }
    "nextFree" -> Plan.nextFree(tasks(a[0]), a[1].i(), way(a[2]), a[3].ms())?.let { mapOf("date" to it.first, "time" to it.second) }
    "planWork" -> { val l = tasks(a[0]); Plan.work(l, l.first { it.id == a[1] }, way(a[2]), a[3].ms()).let { p -> mapOf("slots" to p.slots.map { mapOf("date" to it.date, "time" to it.time, "minutes" to it.minutes) }, "short" to p.short) } }
    "overlapping" -> { val l = tasks(a[0]); Plan.overlapping(l, l.first { it.id == a[1] }).map { it.id } }
    "guessFactor" -> Plan.guessFactor(tasks(a[0]))
    "repeatWords" -> Say.repeats(repeat(a[0]), a[1].s())
    "dayWord" -> Say.day(a[0].s(), a[1].s())
    else -> error("nobody here knows $f")
}

private fun act(d: Planner, o: List<Any?>): Planner = when (val f = o[0].s()) {
    "addTask" -> d.addTask(o[1].s(), draft(o[2]), o[3].s())
    "moveTask" -> d.moveTask(o[1].s(), o[2].i(), o[3].s())
    "updateTask" -> d.updateTask(o[1].s(), draft(o[2]), o.getOrNull(3).q())
    "moveTaskToDay" -> d.moveTaskToDay(o[1].s(), o[2].s(), o[3].s(), o[4].s(), if (o.size > 5) o[5].q() else SAME_TIME)
    "setTaskLength" -> d.setTaskLength(o[1].s(), o[2].s(), o[3].i(), o[4].s())
    "keepForSomeday" -> d.keepForSomeday(o[1].s(), o[2].s())
    "toggleStep" -> d.toggleStep(o[1].s(), o[2].s(), o[3].s())
    "addStep" -> d.addStep(o[1].s(), step(o[2]))
    "planTask" -> d.planTask(o[1].s(), o[2].list().map(::session))
    "startWork" -> d.startWork(o[1].s(), o[2].s(), o[3]?.i(), o[4].ms())
    "extendTimer" -> d.extendTimer(o[1].i(), o[2].ms())
    "cancelTimer" -> d.cancelTimer()
    "bringTasksTo" -> d.bringTasksTo(o[1].list().map { it.s() }, o[2].s())
    "deleteTask" -> d.deleteTask(o[1].s())
    "toggleTask" -> d.toggleTask(o[1].s(), o[2].s())
    "skipOccurrence" -> d.skipOccurrence(o[1].s(), o[2].s())
    "addGoal" -> d.addGoal(o[1].s(), o[2].s(), o[3].n(), o[4].n(), o[5].s())
    "updateGoal" -> o[2].obj().let { d.updateGoal(o[1].s(), it["name"].q(), it["perDay"]?.n(), it["targetD"]?.n()) }
    "setGoalHours" -> d.setGoalHours(o[1].s(), o[2].s(), o[3].n())
    "addGoalHours" -> d.addGoalHours(o[1].s(), o[2].s(), o[3].n())
    "archiveGoal" -> d.archiveGoal(o[1].s(), o[2].b())
    "deleteGoal" -> d.deleteGoal(o[1].s())
    "startTimer" -> d.startTimer(o[1].s(), o[2].ms())
    "stopTimer" -> d.stopTimer(o[1].ms())
    "logPeriod" -> d.logPeriod(o[1].s(), o[2].s(), o[3].q(), o[4].s())
    "startPeriod" -> d.startPeriod(o[1].s(), o[2].s(), o[3].s())
    "endPeriod" -> d.endPeriod(o[1].s())
    "deletePeriod" -> d.deletePeriod(o[1].s())
    "setBudget" -> d.setBudget(o[1].s(), o[2].n(), o[3].n())
    "logSpend" -> d.logSpend(o[1].s(), o[2].s(), o[3].n(), o.getOrNull(4).q())
    "clearSpends" -> d.clearSpends(o[1].s(), o[2].s())
    "addBudgetNote" -> d.addBudgetNote(o[1].s(), o[2].s(), o[3].s())
    "toggleBudgetNote" -> d.toggleBudgetNote(o[1].s())
    "clearDoneBudgetNotes" -> d.clearDoneBudgetNotes()
    "addList" -> d.addList(o[1].s(), o[2].s(), o[3].s(), o[4].i())
    "setListContent" -> d.setListContent(o[1].s(), o[2].s(), o[3].ints())
    "renameList" -> d.renameList(o[1].s(), o[2].s())
    "setListColor" -> d.setListColor(o[1].s(), o[2].i())
    "togglePinnedNote" -> d.togglePinnedNote(o[1].s())
    "deleteList" -> d.deleteList(o[1].s())
    "addSticky" -> d.addSticky(o[1].s(), o[2].s(), o[3].s(), o[4].i())
    "moveSticky" -> d.moveSticky(o[1].s(), o[2].s(), o[3].i())
    "updateSticky" -> o[3].obj().let { d.updateSticky(o[1].s(), o[2].s(), it["text"].q(), it["color"]?.i()) }
    "deleteSticky" -> d.deleteSticky(o[1].s(), o[2].s())
    "markActive" -> d.markActive(o[1].s())
    "toggleCollapsed" -> d.toggleCollapsed(o[1].s())
    "toggleSection" -> d.toggleSection(o[1].s())
    "setSettings" -> o[1].obj().let { d.copy(settings = d.settings.copy(currency = it["currency"].q() ?: d.settings.currency, weekStart = it["weekStart"]?.i() ?: d.settings.weekStart)) }
    else -> error("nobody here knows $f")
}

/** {"set":2} in a question stands for the third of the bigger sets of tasks. */
private fun fill(n: Any?, sets: List<Any?>): Any? = when (n) {
    is Map<*, *> -> if (n.size == 1 && n["set"] is Double) sets[n["set"].i()] else n.mapValues { fill(it.value, sets) }
    is List<*> -> n.map { fill(it, sets) }
    else -> n
}
/** The same tree with every number as a Double, so 3 and 3.0 are one answer. */
private fun even(n: Any?): Any? = when (n) { is Map<*, *> -> n.mapValues { even(it.value) }; is Collection<*> -> n.map(::even); is Number -> n.toDouble() + 0.0; else -> n }
/** Where two answers part, by path, so a long planner does not have to be read to find one wrong field. */
private fun apart(a: Any?, b: Any?, at: String): List<String> = when {
    a == b -> emptyList()
    a is Map<*, *> && b is Map<*, *> -> (a.keys + b.keys).flatMap { k -> if ((k in a) != (k in b)) listOf("  $at.$k: only in the ${if (k in a) "answer" else "result"}") else apart(a[k], b[k], "$at.$k") }
    a is List<*> && b is List<*> && a.size == b.size -> a.indices.flatMap { apart(a[it], b[it], "$at[$it]") }
    else -> listOf("  $at: want ${"$a".take(300)}, got ${"$b".take(300)}")
}

fun main(args: Array<String>) {
    val root = Json.read(File(args[0]).readText()).obj()
    val sets = root["sets"].list()
    val all = root["cases"].list().map { it.obj() }
    var bad = 0
    fun wrong(what: String) { if (++bad <= 12) println(what) }
    for (c in all) {
        val a = fill(c["a"], sets).list()
        val got = even(try { ask(c["f"].s(), a) } catch (e: Exception) { "threw $e ${e.stackTrace.firstOrNull { "planner" in it.className }}" })
        val want = even(c["r"])
        if (got != want) wrong("${c["f"]} ${Json.write(a).take(300)}\n${apart(want, got, "").take(6).joinToString("\n")}")
    }
    // And what only this app does: what it writes, it reads back the same.
    val sample = Sample.make(Settings(), "2026-12-25")
    if (Saved.read(Saved.write(sample, true)) != sample) wrong("a backup does not come back the same")
    val odd = "quotes \" and \\ , a tab\t, a line\n, ৳ and \uD83C\uDF4E"
    if (Json.read(Json.write(odd)) != odd) wrong("words do not come back the same")
    if (Saved.write(Planner(lists = listOf(Note("a", "cut \uD83C")))).toByteArray().decodeToString().let(Saved::read)?.lists?.get(0)?.title != "cut \uD83C") wrong("half a character does not come back")
    for (no in listOf("", "{", "[]", "{\"v\":3,\"data\":{}}", "{\"tasks\":1}", "[1,]", "{\"a\":1}x", "nul")) if (Saved.read(no) != null) wrong("taken for a planner: $no")
    println(if (bad == 0) "all ${all.size} cases agree" else "$bad of ${all.size} cases differ")
    if (bad > 0) exitProcess(1)
}
