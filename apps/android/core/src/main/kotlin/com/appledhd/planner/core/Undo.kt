package com.appledhd.planner.core

object Undo {
    /** Takes back one change and leaves alone whatever was done since: ticking three things off while "task deleted" is still up must survive the undo. */
    fun revert(now: Planner, before: Planner, after: Planner): Planner {
        fun <T> was(of: (Settings) -> T): T = if (of(before.settings) == of(after.settings)) of(now.settings) else of(before.settings)
        return now.copy(
            tasks = rows(now.tasks, before.tasks, after.tasks) { it.id }, goals = rows(now.goals, before.goals, after.goals) { it.id }, periods = rows(now.periods, before.periods, after.periods) { it.id },
            spends = rows(now.spends, before.spends, after.spends) { it.id }, budgetNotes = rows(now.budgetNotes, before.budgetNotes, after.budgetNotes) { it.id }, lists = rows(now.lists, before.lists, after.lists) { it.id },
            budget = if (before.budget != after.budget) before.budget else now.budget, timer = if (before.timer != after.timer) before.timer else now.timer,
            // Only erasing or replacing everything takes days away, and those come back. A day earned since stays.
            activeDays = if ((before.activeDays - after.activeDays.toSet()).isNotEmpty()) (before.activeDays union now.activeDays).sorted() else now.activeDays,
            settings = Settings(
                look = was { it.look }, currency = was { it.currency }, weekStart = was { it.weekStart }, upcomingDays = was { it.upcomingDays }, cardOpacity = was { it.cardOpacity }, artworkUrl = was { it.artworkUrl }, artworkEnabled = was { it.artworkEnabled },
                sections = was { it.sections }, collapsed = was { it.collapsed }, haptics = was { it.haptics }, notifications = was { it.notifications }, cycleLength = was { it.cycleLength }, pinnedNote = was { it.pinnedNote }, guideSeen = was { it.guideSeen }, streak = was { it.streak },
                dayStart = was { it.dayStart }, dayEnd = was { it.dayEnd }, dailyLimit = was { it.dailyLimit }, restDays = was { it.restDays }, bestTime = was { it.bestTime }, remindBy = was { it.remindBy }, tabs = was { it.tabs }, wrapped = was { it.wrapped }, slimSide = was { it.slimSide }, showKeys = was { it.showKeys },
            ),
        )
    }
    private fun <T : Any> rows(now: List<T>, before: List<T>, after: List<T>, id: (T) -> String): List<T> {
        if (before === after) return now
        val was = before.associateBy(id)
        val became = after.associateBy(id)
        val rows = now.filter { id(it) in was || id(it) !in became }.map { r -> val old = was[id(r)]; val changed = became[id(r)]; if (old != null && changed != null && old != changed) old else r }.toMutableList()
        before.forEachIndexed { i, x -> if (id(x) !in became && rows.none { id(it) == id(x) }) rows.add(minOf(i, rows.size), x) }
        return rows
    }
}
