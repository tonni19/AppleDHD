package com.appledhd.planner.core

/** An example week to look around in. Only ever loaded when somebody asks for it. */
object Sample {
    fun make(keep: Settings, today: String): Planner {
        val now = Days.now()
        var n = 0
        fun id() = "sample${n++}${Saved.newId().take(6)}"
        fun on(d: Int) = Days.add(today, d)
        fun task(title: String, day: Int = 0) = PlanTask(id = id(), title = title, date = on(day), createdAt = now)
        fun weekly(vararg days: Int) = Repeat("week", null, days.toList().ifEmpty { null })
        fun steps(vararg l: String) = l.map { Step(id(), it) }
        fun work(name: String, perDay: Double, days: Int, began: Int, vararg log: Pair<Int, Double>) = Goal(id(), name, perDay, days, on(began), log.associate { on(it.first) to it.second }, false, now)
        return Planner(
            tasks = listOf(
                task("statistics lecture", -7).copy(time = "10:00", endTime = "11:30", fixed = true, repeat = weekly(1, 3, 5)),
                task("algorithms lecture", -7).copy(time = "13:00", endTime = "14:30", fixed = true, repeat = weekly(0, 2, 4)),
                task("gym", -7).copy(time = "18:00", endTime = "19:00", repeat = weekly(), doneDates = listOf(on(-7))),
                task("take a short walk").copy(effort = 15, repeat = Repeat("day")),
                task("practise dsa").copy(time = "08:30", endTime = "09:15", done = true, worked = 40),
                task("revise statistics").copy(cat = "important", time = "19:30", endTime = "20:30"),
                task("email the supervisor").copy(cat = "important", effort = 10, steps = steps("open the last email", "write two lines", "send it")),
                task("tidy the desk").copy(effort = 15),
                task("group project report", 6).copy(cat = "vimp", time = "23:59", due = true, effort = 240, steps = steps("make the outline", "write the method part", "add the figures", "read it once aloud"), sessions = (1..4).map { Session(id(), on(it), "16:00", 60) }),
                task("algorithms exam", 9).copy(cat = "vimp", time = "09:00", endTime = "11:00", remind = 60),
                task("trip with the family", 11).copy(endDate = on(13), fixed = true),
                task("return the library books", -2).copy(effort = 20),
                task("learn to make ramen").copy(someday = true), task("sort old photos").copy(someday = true),
            ).map(Shape::settle),
            goals = listOf(
                work("art commission", 2.0, 10, -6, -6 to 2.0, -5 to 2.0, -4 to 1.5, -3 to 2.5, -2 to 2.0, -1 to 1.0),
                work("animation practice", 1.5, 15, -9, -9 to 1.5, -8 to 2.0, -7 to 1.0, -6 to 1.5, -5 to 1.5, -3 to 0.5, -2 to 1.5, -1 to 2.0),
                work("machine learning course", 3.0, 20, -14, -14 to 3.0, -13 to 2.0, -12 to 3.0, -11 to 4.0, -10 to 3.0, -9 to 1.0, -7 to 3.0, -6 to 3.0, -5 to 2.0, -4 to 3.0, -2 to 1.5, -1 to 3.0)),
            periods = listOf(Period(id(), on(-42), on(-38)), Period(id(), on(-13), on(-9))), budget = Budget("week", 3000.0, 5000.0),
            spends = listOf(Spend(id(), on(-4), 260.0, "groceries"), Spend(id(), on(-3), 90.0, "bus fare"), Spend(id(), on(-2), 415.0), Spend(id(), on(-1), 150.0, "coffee")),
            budgetNotes = listOf(BudgetNote(id(), on(-1), "bought bazar", true), BudgetNote(id(), today, "need a new drawing tablet")),
            lists = listOf(
                Note(id(), "monthly rent", color = 0, text = "- flat 3B rent, 12000\n- water bill, 450\n- gas, 1050", checked = listOf(0), updatedAt = now),
                Note(id(), "resolutions", color = 2, text = "- draw every day\n- sleep before 1am\n- finish the ML course", updatedAt = now),
                Note(id(), "ideas", "board", 3, updatedAt = now, stickies = listOf(Sticky(id(), "tomato sticker sheet", 0, 0.0), Sticky(id(), "ask about the animation course", 1, 1.0), Sticky(id(), "birthday gift: a sketchbook?", 2, 2.0)))),
            activeDays = listOf(-12, -11, -10, -6, -5, -4, -3, -2, -1).map(::on),           // six days running until yesterday, so the streak waits for today
            settings = keep.copy(pinnedNote = null, guideSeen = true),
        )
    }
}
