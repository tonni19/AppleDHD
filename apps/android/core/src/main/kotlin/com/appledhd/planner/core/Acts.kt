package com.appledhd.planner.core

import kotlin.math.ceil

// Everything that changes the planner. Each takes one and gives back another; the same rules as src/lib/actions.ts.

private fun <T> List<T>.change(which: (T) -> Boolean, how: (T) -> T) = map { if (which(it)) how(it) else it }
private fun tidy(s: String?) = s?.trim()?.takeIf { it != "" }

// ------------------------------------------------------------ tasks
private fun Planner.task(id: String, how: (PlanTask) -> PlanTask) = copy(tasks = tasks.change({ it.id == id }, how))
private fun PlanTask.session(id: String, how: (Session) -> Session) = copy(sessions = sessions.change({ it.id == id }, how))
/** What the form said, over the fields a task keeps. */
private fun PlanTask.fill(n: Draft, on: String) = copy(
    title = n.title.trim(), cat = n.cat, date = on, time = n.time, note = tidy(n.note), remind = n.remind, repeat = if (n.only == null) n.repeat else null, endDate = n.endDate, endTime = n.endTime,
    due = n.due, effort = n.effort, fixed = n.fixed, someday = n.someday, steps = n.steps.filter { it.text.isNotBlank() }.map { it.copy(text = it.text.trim()) },
)

fun Planner.addTask(id: String, n: Draft, otherwise: String): Planner {
    if (tidy(n.title) == null) return this
    val date = n.date.ifEmpty { otherwise }
    return copy(tasks = tasks + Shape.settle(PlanTask(id = id, title = "", date = date, createdAt = Days.now()).fill(n, date)))
}
/** Up or down within one day. Things at a time are listed by the clock and things without one apart from them, so a move skips over the other kind. */
fun Planner.moveTask(id: String, dir: Int, date: String): Planner {
    fun loose(t: PlanTask) = t.time == null || t.due
    val day = Rules.openFirst(Rules.on(tasks, date)).toMutableList()
    val from = day.indexOfFirst { it.id == id }
    if (from < 0) return this
    var to = from + dir
    while (to in day.indices && loose(day[to]) != loose(day[from])) to += dir
    if (to !in day.indices || day[to].done != day[from].done) return this
    return placed(day.apply { add(to, removeAt(from)) }.map { it.id }, date)
}
/** Puts the things of one day in this order. */
fun Planner.placed(order: List<String>, date: String): Planner {
    val place = order.withIndex().associate { (i, id) -> id to i + 1.0 }
    return copy(tasks = tasks.change({ it.id in place }) { if (it.repeat == null) it.copy(order = place.getValue(it.id)) else it.copy(dayOrder = (it.dayOrder ?: emptyMap()) + (date to place.getValue(it.id))) })
}
/** Saves the form. With `only` set, that turn of a repeating task leaves the series and becomes a task of its own, under [newId]. */
fun Planner.updateTask(id: String, n: Draft, newId: String? = null): Planner {
    val task = tasks.firstOrNull { it.id == id }
    if (tidy(n.title) == null || task == null) return this
    if (n.only != null && task.repeat != null && newId != null) return takeOut(task, n.only, newId) { Shape.settle(it.fill(n, n.date.ifEmpty { n.only })) }
    return task(id) { t ->
        val date = n.date.ifEmpty { t.date }                            // an emptied date means "leave it where it was", never "nowhere"
        val next = Shape.settle(t.fill(n, date).copy(
            order = if (date == t.date) t.order else 0.0, done = n.repeat == null && if (t.repeat == null) t.done else date in t.doneDates,
            doneDates = if (n.repeat == null) emptyList() else if (t.repeat == null && t.done) listOf(date) else t.doneDates, skipDates = if (n.repeat == null) emptyList() else t.skipDates,
        ))
        // Time planned after a deadline that has moved closer is no help any more.
        next.copy(sessions = next.sessions.filter { it.done || it.date <= next.date })
    }
}
/** Takes one turn out of a repeating task and keeps it as a task of its own. */
private fun Planner.takeOut(task: PlanTask, start: String, newId: String, shape: (PlanTask) -> PlanTask): Planner {
    val span = Shape.span(task)
    val single = task.copy(
        id = newId, date = start, repeat = null, done = start in task.doneDates, doneDates = emptyList(), skipDates = emptyList(), order = 0.0, dayOrder = null,
        endDate = if (span > 0) Days.add(start, span) else task.endDate, steps = task.steps.map { it.copy(doneOn = if (it.doneOn == start) start else null) },
    )
    val skipped = skipOccurrence(task.id, start)
    return skipped.copy(tasks = skipped.tasks + shape(single))
}
/** Stands for "at the time it already has", because no time at all is a time too. */
const val SAME_TIME = "same"
/** The same task beginning on another day, and at another time when one is given. It stays exactly as long as it was. */
private fun PlanTask.shifted(to: String, at: String? = SAME_TIME): PlanTask {
    val span = Shape.span(this)
    var next = copy(date = to, order = if (to == date) order else 0.0, endDate = if (span > 0) Days.add(to, span) else endDate)
    if (at != SAME_TIME && at != time) {
        next = next.copy(time = at)
        // Giving a time to something that takes an hour sets that hour aside.
        val takes = Shape.length(this) ?: if (due) null else effort
        if (at == null) next = next.copy(endTime = null) else if (takes != null) next = next.lasting(takes)
    }
    return Shape.settle(next)
}
private fun PlanTask.lasting(minutes: Int): PlanTask { val end = Shape.toMin(time!!) + minutes; return copy(endTime = Shape.toClock(end), endDate = if (end >= 1440) Days.add(date, end / 1440) else null) }
/** Puts a task on another day, at another time, or both. [from] is the day this turn of it began. */
fun Planner.moveTaskToDay(id: String, from: String, to: String, newId: String, time: String? = SAME_TIME): Planner {
    val (own, session) = Rules.rowId(id)
    val task = tasks.firstOrNull { it.id == own } ?: return this
    if (session != null) return task(own) { t -> t.session(session) { it.copy(date = to, time = if (time == null || time == SAME_TIME) it.time else time) } }
    if (from == to && (time == SAME_TIME || time == task.time)) return this
    if (task.repeat == null) return task(id) { it.copy(someday = false).shifted(to, time) }
    return if (time == SAME_TIME && Rules.occursOn(task, to)) skipOccurrence(id, from) else takeOut(task, from, newId) { it.shifted(to, time) }
}
/** Changes when something ends, by how many minutes it lasts. */
fun Planner.setTaskLength(id: String, start: String, minutes: Int, newId: String): Planner {
    val (own, session) = Rules.rowId(id)
    val task = tasks.firstOrNull { it.id == own } ?: return this
    if (session != null) return task(own) { t -> t.session(session) { it.copy(minutes = minutes) } }
    fun stretch(t: PlanTask) = if (t.time == null) t else Shape.settle(t.lasting(minutes))
    return if (task.repeat == null) task(id, ::stretch) else takeOut(task, start, newId, ::stretch)
}
fun Planner.bringTasksTo(ids: Collection<String>, date: String) = copy(tasks = tasks.change({ it.repeat == null && it.id in ids }) { it.copy(someday = false).shifted(date) })
/** Lets a task wait for some day. One turn of a repeating task is simply left out. */
fun Planner.keepForSomeday(id: String, date: String): Planner {
    val task = tasks.firstOrNull { it.id == id } ?: return this
    return if (task.repeat != null) skipOccurrence(id, date) else task(id) { Shape.settle(it.copy(someday = true, order = 0.0)) }
}
/** Deletes a task, or takes one planned session off it. */
fun Planner.deleteTask(id: String): Planner {
    val (own, session) = Rules.rowId(id)
    val o = if (session != null) task(own) { t -> Shape.settle(t.copy(sessions = t.sessions.filter { it.id != session })) } else copy(tasks = tasks.filter { it.id != id })
    val timed = timer?.taskId ?: return o
    return if (timed == id || session == null && Rules.rowId(timed).first == id) o.copy(timer = null) else o
}
/** [date] is the day this turn of the task began. */
fun Planner.toggleTask(id: String, date: String): Planner {
    val (own, session) = Rules.rowId(id)
    return task(own) { t -> if (session != null) t.session(session) { it.copy(done = !it.done) } else if (t.repeat == null) t.copy(done = !t.done) else t.copy(doneDates = if (date in t.doneDates) t.doneDates - date else t.doneDates + date) }
}
fun Planner.toggleStep(id: String, step: String, date: String) = task(Rules.rowId(id).first) { t -> t.copy(steps = t.steps.change({ it.id == step }) { it.copy(doneOn = if (Rules.stepDone(t.copy(date = date), it)) null else date) }) }
fun Planner.addStep(id: String, step: Step) = if (step.text.isBlank()) this else task(Rules.rowId(id).first) { it.copy(steps = it.steps + step) }
/** Sets the time planned for something due, keeping whatever was already worked. */
fun Planner.planTask(id: String, sessions: List<Session>) = task(id) { t -> Shape.settle(t.copy(sessions = (t.sessions.filter { it.done } + sessions).sortedWith(compareBy({ it.date }, { it.time })))) }
fun Planner.skipOccurrence(id: String, date: String) = copy(tasks = tasks.change({ it.id == id && it.repeat != null && date !in it.skipDates }) { it.copy(skipDates = it.skipDates + date, doneDates = it.doneDates - date) })

// ------------------------------------------------------------ goals
private fun Planner.goal(id: String, how: (Goal) -> Goal) = copy(goals = goals.change({ it.id == id }, how))
fun Planner.addGoal(id: String, name: String, perDay: Double, days: Double, today: String): Planner { val n = tidy(name) ?: return this; return copy(goals = goals + Goal(id, n, maxOf(0.25, perDay), maxOf(1.0, round(days)).toInt(), today, createdAt = Days.now())) }
fun Planner.updateGoal(id: String, name: String?, perDay: Double?, days: Double?) = goal(id) { g -> g.copy(name = tidy(name) ?: g.name, perDay = perDay?.let { maxOf(0.25, it) } ?: g.perDay, targetD = days?.let { maxOf(1.0, round(it)).toInt() } ?: g.targetD) }
fun Planner.deleteGoal(id: String) = copy(goals = goals.filter { it.id != id }, timer = timer?.takeIf { it.goalId != id })
fun Planner.archiveGoal(id: String, on: Boolean) = goal(id) { it.copy(archived = on) }
fun Planner.setGoalHours(id: String, date: String, hours: Double) = goal(id) { val v = round2(hours.coerceIn(0.0, 24.0)); it.copy(log = if (v <= 0) it.log - date else it.log + (date to v)) }
fun Planner.addGoalHours(id: String, date: String, by: Double): Planner { val g = goals.firstOrNull { it.id == id } ?: return this; return setGoalHours(id, date, (g.log[date] ?: 0.0) + by) }
fun Planner.startTimer(goal: String, now: Double) = stopTimer(now).copy(timer = WorkTimer(goal, null, null, null, now))
/** Starts working on a task for so many minutes, or for as long as it takes. Whatever was already being timed is written down first. */
fun Planner.startWork(id: String, date: String, minutes: Int?, now: Double) = stopTimer(now).copy(timer = WorkTimer(null, id, date, minutes, now))
/** A little longer, counted from now when the time was already up. */
fun Planner.extendTimer(minutes: Int, now: Double): Planner { val t = timer ?: return this; return copy(timer = t.copy(minutes = maxOf(t.minutes ?: 0, ceil((now - t.startedAt) / 60000).toInt()) + minutes)) }
fun Planner.cancelTimer() = copy(timer = null)
/** Writes down the time worked, each side of midnight on its own day. A timer left running counts for eight hours at most, and under a minute is a slip of the finger. */
fun Planner.stopTimer(now: Double): Planner {
    val t = timer ?: return this
    var o = copy(timer = null)
    val end = minOf(now, t.startedAt + 8 * 3600000.0)
    if (t.goalId == null) {
        val worked = round((end - t.startedAt) / 60000).toInt()
        return if (t.taskId != null && worked > 0) o.task(Rules.rowId(t.taskId).first) { it.copy(worked = (it.worked ?: 0) + worked) } else o
    }
    if (end - t.startedAt < 60000) return o
    var from = t.startedAt
    while (from < end) { val day = Days.iso(Days.moment(from)); val to = minOf(end, Days.at(Days.add(day, 1), null)); o = o.addGoalHours(t.goalId, day, (to - from) / 3600000); from = to }
    return o
}

// ------------------------------------------------------------ cycle
/** Only the newest period can still be going. An older one left open gets an end: the usual length, and never into the one after it. */
fun Planner.logPeriod(id: String, start: String, end: String?, today: String): Planner {
    val usual = Rules.cycle(periods, null, today).duration
    val l = (periods.filter { it.start != start && it.id != id } + Period(id, start, end?.takeIf { it >= start })).sortedBy { it.start }.toMutableList()
    for (i in 0 until l.size - 1) { val last = l[i].end ?: Days.add(l[i].start, usual - 1); l[i] = l[i].copy(end = if (last < l[i + 1].start) last else Days.add(l[i + 1].start, -1)) }
    return copy(periods = l)
}
fun Planner.startPeriod(id: String, date: String, today: String): Planner {
    if (periods.any { it.start == date }) return this
    val target = Rules.periodOn(periods, date, Rules.cycle(periods, null, today).duration, today) ?: periods.firstOrNull { it.start > date && Days.between(date, it.start) <= 10 }
    return if (target == null) logPeriod(id, date, null, today) else logPeriod(target.id, date, target.end, today)
}
fun Planner.endPeriod(date: String): Planner { val t = Rules.endingOn(periods, date) ?: return this; return copy(periods = periods.change({ it.id == t.id }) { it.copy(end = date) }) }
fun Planner.reopenPeriod(id: String) = copy(periods = periods.change({ it.id == id }) { it.copy(end = null) })
fun Planner.deletePeriod(id: String) = copy(periods = periods.filter { it.id != id })

// ------------------------------------------------------------ budget
fun Planner.setBudget(scope: String, amount: Double, saving: Double) = copy(budget = Budget(scope, maxOf(0.0, amount), maxOf(0.0, saving)))
fun Planner.logSpend(id: String, date: String, amount: Double, label: String?) = if (amount == 0.0) this else copy(spends = spends + Spend(id, date, amount, tidy(label)))
fun Planner.deleteSpend(id: String) = copy(spends = spends.filter { it.id != id })
fun Planner.clearSpends(from: String, to: String) = copy(spends = spends.filter { it.date !in from..to })
fun Planner.addBudgetNote(id: String, text: String, date: String): Planner { val t = tidy(text) ?: return this; return copy(budgetNotes = budgetNotes + BudgetNote(id, date, t)) }
fun Planner.toggleBudgetNote(id: String) = copy(budgetNotes = budgetNotes.change({ it.id == id }) { it.copy(done = !it.done) })
fun Planner.deleteBudgetNote(id: String) = copy(budgetNotes = budgetNotes.filter { it.id != id })
fun Planner.clearDoneBudgetNotes() = copy(budgetNotes = budgetNotes.filter { !it.done })

// ------------------------------------------------------------ notepad
private fun Planner.note(id: String, how: (Note) -> Note) = copy(lists = lists.change({ it.id == id }) { how(it).copy(updatedAt = Days.now()) })
fun Planner.addList(id: String, title: String, kind: String, color: Int) = copy(lists = lists + Note(id, tidy(title) ?: "untitled note", kind, color, updatedAt = Days.now()))
fun Planner.setListContent(id: String, text: String, ticked: List<Int>) = note(id) { it.copy(text = text, checked = ticked) }
fun Planner.renameList(id: String, title: String): Planner { val t = tidy(title) ?: return this; return note(id) { it.copy(title = t) } }
fun Planner.setListColor(id: String, color: Int) = note(id) { it.copy(color = color) }
fun Planner.deleteList(id: String) = copy(lists = lists.filter { it.id != id }, settings = if (settings.pinnedNote == id) settings.copy(pinnedNote = null) else settings)
fun Planner.togglePinnedNote(id: String) = copy(settings = settings.copy(pinnedNote = if (settings.pinnedNote == id) null else id))
fun Planner.addSticky(note: String, id: String, text: String, color: Int) = note(note) { l -> l.copy(stickies = l.stickies + Sticky(id, text.trim(), color, (l.stickies.maxOfOrNull { it.order } ?: -1.0) + 1)) }
fun Planner.updateSticky(note: String, id: String, text: String?, color: Int?) = note(note) { l -> l.copy(stickies = l.stickies.change({ it.id == id }) { it.copy(text = text ?: it.text, color = color ?: it.color) }) }
fun Planner.deleteSticky(note: String, id: String) = note(note) { l -> l.copy(stickies = l.stickies.filter { it.id != id }) }
fun Planner.moveSticky(note: String, id: String, to: Int) = note(note) { l ->
    val s = l.stickies.sortedBy { it.order }.toMutableList()
    val from = s.indexOfFirst { it.id == id }
    if (from < 0 || to.coerceIn(0, s.size - 1) == from) return@note l
    s.add(to.coerceIn(0, s.size - 1), s.removeAt(from))
    l.copy(stickies = s.mapIndexed { i, x -> x.copy(order = i.toDouble()) })
}

// ------------------------------------------------------------ streak and settings
fun Planner.markActive(today: String) = if (today in activeDays) this else copy(activeDays = (activeDays + today).sorted().takeLast(800))
private fun flip(m: Map<String, Boolean>, k: String) = m + (k to !(m[k] ?: true))
fun Planner.toggleCollapsed(key: String) = copy(settings = settings.copy(collapsed = flip(settings.collapsed, key)))
fun Planner.toggleSection(key: String) = copy(settings = settings.copy(sections = flip(settings.sections, key)))
