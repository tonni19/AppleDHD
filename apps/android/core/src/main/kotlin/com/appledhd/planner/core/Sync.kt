package com.appledhd.planner.core

/** Without a value the thing was taken away. [base] is only on what is written on a page: the last version of it from another device that this one grew out of. */
class Known(val value: Any?, val live: Boolean, val t: Double, val d: String, val base: Double? = null)
class SyncState(val dev: String, val clock: Double, val all: Map<String, Known>)

/**
 * One planner on several devices, the same rules as src/lib/sync.ts: the planner is looked at as many small things,
 * each remembers when it was last changed and on which device, and of two versions the later one counts.
 */
object Sync {
    private class Kind(val name: String? = null, val together: List<String> = emptyList(), val each: String? = null, val marks: List<String> = emptyList(), val rows: String? = null)
    private val KINDS = linkedMapOf(
        "tasks" to Kind("when", listOf("date", "time", "endDate", "endTime", "due", "someday", "repeat"), "dayOrder", listOf("doneDates", "skipDates")),
        "goals" to Kind(each = "log"), "periods" to Kind("span", listOf("start", "end")), "spends" to Kind(), "budgetNotes" to Kind(), "lists" to Kind("page", listOf("text", "checked"), rows = "stickies"),
    )
    /** What belongs to the device and not to the person. */
    private val HERE = setOf("cardOpacity", "artworkUrl", "artworkEnabled", "collapsed", "haptics", "notifications", "slimSide", "showKeys")

    private fun esc(s: String) = s.replace("~", "~0").replace("/", "~1")
    private fun unesc(s: String) = s.replace("~1", "/").replace("~0", "~")
    private fun parent(key: String) = key.substringBeforeLast('/', "")
    private fun off(v: Any?) = v == null || v == false
    @Suppress("UNCHECKED_CAST") private fun Any?.tree() = this as? Map<String, Any?> ?: emptyMap()
    private fun Any?.rows() = (this as? List<*> ?: emptyList<Any?>()).map { it.tree() }
    private fun Map<String, Any?>.id() = this["id"] as String
    /** Every number as one kind, the way it comes back out of a file: 2 and 2.0 are the same thing. */
    private fun plain(v: Any?): Any? = when (v) { is Number -> v.toDouble(); is Map<*, *> -> v.entries.associate { (k, x) -> k as String to plain(x) }; is Collection<*> -> v.map(::plain); else -> v }
    private fun tree(d: Planner) = plain(Saved.tree(d)).tree()

    /** The planner in small things. */
    fun flatten(d: Planner) = flatten(tree(d))
    private fun flatten(root: Map<String, Any?>): Map<String, Any?> = buildMap {
        for ((list, kind) in KINDS) for (row in root[list].rows()) {
            val at = "$list/${esc(row.id())}"
            put(at, true)
            val group = LinkedHashMap<String, Any?>()
            for ((k, v) in row) {
                // What is not there and what is off are the same thing.
                if (k == "id" || off(v)) continue
                when (k) {
                    in kind.together -> group[k] = v
                    kind.each -> for ((x, y) in v.tree()) put("$at/$k/${esc(x)}", y)
                    in kind.marks -> for (x in v as List<*>) put("$at/$k/${esc(x as String)}", true)
                    kind.rows -> for (s in v.rows()) {
                        val under = "$at/$k/${esc(s.id())}"
                        put(under, true)
                        for ((x, y) in s) if (x != "id" && !off(y)) put("$under/$x", y)
                    }
                    else -> put("$at/$k", v)
                }
            }
            kind.name?.let { put("$at/$it", group) }
        }
        put("budget", root["budget"]); put("timer", root["timer"])
        for (x in root["activeDays"] as List<*>) put("activeDays/$x", true)
        for ((k, v) in root["settings"].tree()) if (k !in HERE) { if (k == "sections") for ((x, y) in v.tree()) put("settings/sections/$x", y) else put("settings/$k", v) }
    }

    private fun later(a: Known, b: Known) = a.t > b.t || (a.t == b.t && a.d > b.d)
    private fun isPage(key: String) = key.startsWith("lists/") && key.endsWith("/page") && key.count { it == '/' } == 2

    /** Whatever belonged to something that was taken away goes with it. */
    private fun prune(all: Map<String, Known>) = all.filterKeys { key ->
        var up = parent(key)
        var gone = false
        while (up != "" && !gone) { gone = all[up]?.live == false; up = parent(up) }
        !gone
    }

    /** Notes down what changed between two moments on this device. The clock never runs backwards, even when the device's own does. */
    fun stamp(s: SyncState, was: Map<String, Any?>, now: Map<String, Any?>, time: Double): SyncState {
        val changed = now.filter { (k, v) -> k !in was || was[k] != v }
        val gone = was.keys.filter { it !in now && (parent(it) !in was || parent(it) in now) }
        if (changed.isEmpty() && gone.isEmpty()) return s
        val clock = maxOf(s.clock + 1, time)
        val all = LinkedHashMap(s.all)
        for ((k, v) in changed) {
            val old = s.all[k]
            all[k] = Known(v, true, clock, s.dev, if (!isPage(k)) null else if (old == null) 0.0 else if (old.d == s.dev) old.base ?: 0.0 else old.t)
        }
        for (k in gone) all[k] = Known(null, false, clock, s.dev)
        return SyncState(s.dev, clock, prune(all))
    }

    /** The day a planner was last used, as a moment: what two devices that never met are compared by. */
    private fun fresh(root: Map<String, Any?>): Double {
        val day = (root["activeDays"] as List<*>).lastOrNull()?.let { java.time.LocalDate.parse(it as String).toEpochDay() * 86400000.0 } ?: 0.0
        return listOf("tasks" to "createdAt", "lists" to "updatedAt", "goals" to "createdAt").flatMap { (list, at) -> root[list].rows().map { it[at] as Double } }.fold(maxOf(2.0, day), ::maxOf)
    }

    /**
     * A device joins with the planner it already has. Its rows are added to what the others have. Settings that were
     * never touched count for nothing, so a new device takes on the ones that were chosen elsewhere.
     */
    fun join(dev: String, d: Planner): SyncState {
        val root = tree(d)
        val untouched = flatten(Planner())
        val t = fresh(root)
        return SyncState(dev, t, flatten(root).mapValues { (k, v) -> Known(v, true, if (k.substringBefore('/') in KINDS) t else if (k in untouched && untouched[k] == v) 0.0 else 1.0, dev, if (isPage(k)) 0.0 else null) })
    }

    private fun text(e: Known) = e.value.tree()["text"] as? String ?: ""
    private fun copyOf(at: String, lost: Known, title: Known?): Map<String, Known> {
        val to = "$at-${lost.t.toLong().toString(36)}"
        fun e(v: Any?, b: Double? = null) = Known(v, true, lost.t, lost.d, b)
        return mapOf(to to e(true), "$to/title" to e("${title?.value ?: "note"} (the other copy)"), "$to/kind" to e("page"), "$to/color" to e(0.0), "$to/page" to e(lost.value, 0.0), "$to/updatedAt" to e(lost.t))
    }

    /** Puts together what two devices know. */
    fun merge(mine: SyncState, theirs: Map<String, Known>): SyncState {
        val all = LinkedHashMap(mine.all)
        val copies = mutableListOf<Pair<String, Map<String, Known>>>()
        var clock = mine.clock
        for ((key, b) in theirs) {
            clock = maxOf(clock, b.t)
            val a = all[key]
            if (a == null) { all[key] = b; continue }
            val (won, lost) = if (later(b, a)) b to a else a to b
            all[key] = won
            // Both were written without knowing of the other: the one that lost is kept as a note of its own.
            if (isPage(key) && won.live && lost.live && won.d != lost.d && lost.t > (won.base ?: 0.0)) {
                val text = text(lost).trim()
                if (text != "" && text !in text(won)) copies += parent(key) to copyOf(parent(key), lost, all["${parent(key)}/title"])
            }
        }
        // Both devices may do this, each on its own, and come to the same copy. One that was thrown away since stays away.
        for ((of, copy) in copies) if (all[of]?.live == true) for ((k, e) in copy) if (all[k]?.let { later(e, it) } != false) all[k] = e
        return SyncState(mine.dev, clock, prune(all))
    }

    /** The planner that comes out of it. What is on this device keeps its place in the lists, and the device keeps the settings that are only its own. */
    @Suppress("UNCHECKED_CAST")
    fun build(all: Map<String, Known>, here: Planner): Planner {
        val mine = tree(here)
        val days = mutableListOf<Any?>()
        val settings = LinkedHashMap(mine["settings"].tree())
        val sections = LinkedHashMap(settings["sections"].tree()).also { settings["sections"] = it }
        val root = linkedMapOf<String, Any?>("activeDays" to days, "budget" to mine["budget"], "timer" to null, "settings" to settings)
        val rows = HashMap<String, LinkedHashMap<String, LinkedHashMap<String, Any?>>>()
        val born = HashMap<String, Double>()
        for ((key, e) in all.filterValues { it.live }.toSortedMap()) {
            val p = key.split('/')
            val list = p[0]
            if (list == "budget" || list == "timer") { root[list] = e.value; continue }
            if (list == "activeDays") { p.getOrNull(1)?.let(days::add); continue }
            if (list == "settings") { if (p.size > 2 && p[1] == "sections") sections[p[2]] = e.value else if (p.size > 1) settings[p[1]] = e.value; continue }
            val kind = KINDS[list] ?: continue
            if (p.size < 2) continue
            val id = unesc(p[1])
            val of = rows.getOrPut(list) { LinkedHashMap() }
            if (p.size == 2) { of[id] = linkedMapOf("id" to id); born[key] = e.t; continue }
            val row = of[id] ?: continue
            val field = p[2]
            when {
                p.size == 3 -> if (kind.name == field) row.putAll(e.value.tree()) else row[field] = e.value
                kind.each == field -> (row.getOrPut(field) { LinkedHashMap<String, Any?>() } as MutableMap<String, Any?>)[unesc(p[3])] = e.value
                field in kind.marks -> (row.getOrPut(field) { mutableListOf<Any?>() } as MutableList<Any?>).add(unesc(p[3]))
                kind.rows == field -> {
                    val inner = row.getOrPut(field) { mutableListOf<Any?>() } as MutableList<MutableMap<String, Any?>>
                    if (p.size == 4) inner += linkedMapOf("id" to unesc(p[3])) else inner.find { it["id"] == unesc(p[3]) }?.set(p[4], e.value)
                }
            }
        }
        for (list in KINDS.keys) {
            val place = mine[list].rows().withIndex().associate { (i, r) -> r.id() to i }
            root[list] = rows[list].orEmpty().entries.sortedWith(compareBy({ place[it.key] ?: Int.MAX_VALUE }, { born["$list/${esc(it.key)}"] }, { it.key })).map { it.value }
        }
        // The same period, put down on two devices.
        val starts = LinkedHashMap<Any?, MutableMap<String, Any?>>()
        for (p in root["periods"] as List<MutableMap<String, Any?>>) { val was = starts.putIfAbsent(p["start"], p); if (was != null && was["end"] == null) was["end"] = p["end"] }
        root["periods"] = starts.values.toList()
        return Saved.migrate(mapOf("v" to Saved.VERSION.toDouble(), "data" to root))
    }

    // ------------------------------------------------------------ as a text
    fun tree(all: Map<String, Known>): Map<String, Any?> = all.mapValues { (_, e) -> buildMap { if (e.live) put("v", e.value); put("t", e.t); put("d", e.d); e.base?.let { put("b", it) } } }
    fun tree(s: SyncState): Map<String, Any?> = mapOf("dev" to s.dev, "clock" to s.clock, "all" to tree(s.all))
    /** What another device wrote. Anything that is not an entry is passed over. */
    fun entries(n: Any?): Map<String, Known> = buildMap { for ((k, x) in n.tree()) { val e = x.tree(); put(k, Known(e["v"], "v" in e, e["t"] as? Double ?: continue, e["d"] as? String ?: continue, e["b"] as? Double)) } }
    fun state(n: Any?): SyncState? { val o = n.tree(); return SyncState(o["dev"] as? String ?: return null, o["clock"] as? Double ?: return null, entries(o["all"])) }
}
