package com.appledhd.planner.core

// What the planner holds. The names and the shape are the ones the website and the Windows app save, so a backup from one opens in the others.
// Everything here is replaced, never changed in place: undo is only a matter of keeping the planner from before.

/** [days] are the weekdays of a weekly repeat, 0 for Sunday; null means the weekday it began on. */
data class Repeat(val every: String, val until: String? = null, val days: List<Int>? = null)
/** One small piece of a task. [doneOn] is the turn it was ticked for, so a repeating task starts afresh each time. */
data class Step(val id: String, val text: String, val doneOn: String? = null)
/** Time set aside to work towards something that is due later. */
data class Session(val id: String, val date: String, val time: String, val minutes: Int, val done: Boolean = false)

data class PlanTask(
    val id: String,
    val title: String,
    val cat: String = "mild",
    /** The day it is on; for a repeating task, the day the series starts. */
    val date: String,
    /** "HH:MM", or null for the whole day. */
    val time: String? = null,
    /** The last day, when it is not the first. */
    val endDate: String? = null,
    /** "HH:MM" on the last day. Only ever together with a time. */
    val endTime: String? = null,
    /** The date and time are when it has to be finished, not when it happens. */
    val due: Boolean = false,
    /** Minutes it will probably take, for anything without a start and an end. */
    val effort: Int? = null,
    /** Minutes worked on it with the timer. */
    val worked: Int? = null,
    /** Happens whether or not anyone ticks it: a class, a meeting, a birthday. */
    val fixed: Boolean = false,
    /** Kept for some day, so it belongs to no date. */
    val someday: Boolean = false,
    val steps: List<Step> = emptyList(),
    val sessions: List<Session> = emptyList(),
    /** Set only on the row standing for one session, never saved. Such a row looks like any other task, with an id of "task#session". */
    val session: String? = null,
    val done: Boolean = false,
    val note: String? = null,
    /** Minutes before the task to say so; null for never. */
    val remind: Int? = null,
    val repeat: Repeat? = null,
    val doneDates: List<String> = emptyList(),
    val skipDates: List<String> = emptyList(),
    /** Its place in the day when somebody arranged it by hand, from 1. Zero: nobody did, so it goes by time. */
    val order: Double = 0.0,
    val dayOrder: Map<String, Double>? = null,
    val createdAt: Double = 0.0,
)

data class Goal(
    val id: String,
    val name: String,
    val perDay: Double = 1.0,
    val targetD: Int = 1,
    val startDate: String = "",
    /** Hours worked, by day. */
    val log: Map<String, Double> = emptyMap(),
    val archived: Boolean = false,
    val createdAt: Double = 0.0,
)

data class Period(val id: String, val start: String, val end: String? = null)
data class Budget(val scope: String = "week", val amount: Double = 0.0, val saving: Double = 0.0)
data class Spend(val id: String, val date: String, val amount: Double, val label: String? = null)
data class BudgetNote(val id: String, val date: String, val text: String, val done: Boolean = false)
data class Sticky(val id: String, val text: String, val color: Int, val order: Double)

data class Note(
    val id: String,
    val title: String,
    /** "page" to write on, or "board" to stick things to. */
    val kind: String = "page",
    val color: Int = 0,
    val text: String = "",
    /** The lines that are ticked, by number. */
    val checked: List<Int> = emptyList(),
    val stickies: List<Sticky> = emptyList(),
    val updatedAt: Double = 0.0,
)

/** What is being worked on: a goal, or a task (or one session of it) on a day. Without minutes it runs until it is stopped. */
data class WorkTimer(val goalId: String?, val taskId: String?, val date: String?, val minutes: Int?, val startedAt: Double)

data class Settings(
    val look: String = "peach",
    val currency: String = "৳",
    /** 0 for Sunday to 6 for Saturday. */
    val weekStart: Int = 0,
    val upcomingDays: Int = 30,
    val cardOpacity: Double = 0.96,
    val artworkUrl: String = "/artwork/home_bg.png",
    val artworkEnabled: Boolean = true,
    val sections: Map<String, Boolean> = KEYS.associateWith { true },
    val collapsed: Map<String, Boolean> = KEYS.associateWith { it in PICKABLE },
    val haptics: Boolean = true,
    val notifications: Boolean = true,
    val cycleLength: Int? = null,
    val pinnedNote: String? = null,
    val guideSeen: Boolean = false,
    val streak: Boolean = true,
    /** The part of the day that gets planned. */
    val dayStart: String = "08:00",
    val dayEnd: String = "22:00",
    /** The most planned work one day may hold, in minutes. */
    val dailyLimit: Int = 180,
    val restDays: List<Int> = emptyList(),
    /** "morning", "afternoon", "evening", or null for no preference. */
    val bestTime: String? = null,
    /** The reminder a new timed task starts with; null for none. */
    val remindBy: Int? = 10,
    /** The two pages of your own in a phone's tab bar. */
    val tabs: List<String> = listOf("goals", "notes"),
    /** The last evening the day was closed, so it is asked once. */
    val wrapped: String? = null,
    /** The side bar of a large window folded to its drawings. */
    val slimSide: Boolean = false,
    /** Little key caps next to what a key does; only the computer shows them. */
    val showKeys: Boolean = false,
) {
    fun shows(key: String) = sections[key] ?: true

    companion object {
        val KEYS = listOf("calendar", "today", "upcoming", "goals", "cycle", "budget", "notes")
        val PICKABLE = listOf("goals", "notes", "budget", "cycle")
        fun label(key: String) = when (key) { "today" -> "today's plan"; "goals" -> "extra goals"; "cycle" -> "menstrual cycle"; "budget" -> "budget planner"; "notes" -> "notepad"; else -> key }
    }
}

data class Planner(
    val tasks: List<PlanTask> = emptyList(),
    val goals: List<Goal> = emptyList(),
    val periods: List<Period> = emptyList(),
    val budget: Budget = Budget(),
    val spends: List<Spend> = emptyList(),
    val budgetNotes: List<BudgetNote> = emptyList(),
    val lists: List<Note> = emptyList(),
    val activeDays: List<String> = emptyList(),
    val settings: Settings = Settings(),
    val timer: WorkTimer? = null,
) {
    val empty get() = tasks.isEmpty() && goals.isEmpty() && periods.isEmpty() && spends.isEmpty() && budgetNotes.isEmpty() && lists.isEmpty()
}

/** What the task form holds while it is open. */
data class Draft(
    val id: String? = null,
    val title: String = "",
    val cat: String = "mild",
    val date: String = "",
    val time: String? = null,
    val note: String = "",
    val remind: Int? = null,
    val repeat: Repeat? = null,
    val endDate: String? = null,
    val endTime: String? = null,
    val due: Boolean = false,
    val effort: Int? = null,
    val fixed: Boolean = false,
    val someday: Boolean = false,
    val steps: List<Step> = emptyList(),
    /** For a repeating task: the one date being changed, or null to change every time. */
    val only: String? = null,
)
