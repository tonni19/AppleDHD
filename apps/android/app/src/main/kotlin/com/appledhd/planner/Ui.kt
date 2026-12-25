package com.appledhd.planner

import android.content.Context
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import com.appledhd.planner.core.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

/** The arrangements, decided by the room there is and not by the name of the device: a phone's one column, a phone on its side, a tablet upright, a tablet on its side, and the desk a large tablet or a screen makes. */
enum class Mode { Phone, Low, Tablet, TabletWide, Desk, Wide }
data class Place(val name: String, val param: String? = null)
/** The window, and what the status bar, the camera and the gesture bar take of it. */
class Room(val w: Dp, val h: Dp, val top: Dp, val foot: Dp, val left: Dp, val right: Dp)

/** Something that opens over the page. On a phone it comes up from the foot, on a tablet it stands in the middle; a small one is in the middle everywhere. */
class Sheet(
    val name: String, val title: String, val art: String? = null, val ink: Color? = null, val width: Int = 520, val small: Boolean = false, val high: Boolean = false, val gone: () -> Unit = {},
    /** The buttons that end it stay in sight under it, however long it is. */
    val foot: (@Composable RowScope.(Sheet) -> Unit)? = null, val body: @Composable ColumnScope.(Sheet) -> Unit,
) { var leaving by mutableStateOf(false) }

class Notice(val text: String, val act: String? = null, val run: (() -> Unit)? = null)
/** A task on its way to another day, under the finger. */
class Carry(val task: PlanTask, val on: String) { var at by mutableStateOf(Offset.Zero); var over by mutableStateOf<String?>(null) }

/** Where you are and what is open. The planner itself is in the [Store]; each screen is in a file of its own. */
@Stable class Ui(val context: Context, val store: Store) {
    val D: Planner get() = store.data
    val S: Settings get() = store.data.settings
    var scope: CoroutineScope? = null
    /** A small tap in the hand, for the moment something is ticked off. */
    var buzz: () -> Unit = {}
    lateinit var files: Files
    /** The other devices, and the way to them: Google's own window. */
    var cloud: Cloud? = null
    var signIn: () -> Unit = {}
    /** Asks for the right to remind, the first time there is something to remind of. Says whether Android showed the question. */
    var askPermission: () -> Boolean = { false }
    fun askForReminders() = S.notifications && askPermission()

    var mode by mutableStateOf(Mode.Phone); private set
    val side get() = mode != Mode.Phone
    val floored get() = side && mode != Mode.Low && S.artworkEnabled
    val roomy get() = mode == Mode.Desk || mode == Mode.Wide
    val labels get() = roomy && !S.slimSide
    val dayBeside get() = mode >= Mode.Tablet
    val noteBeside get() = mode >= Mode.TabletWide

    // ------------------------------------------------------------ the clock
    var today by mutableStateOf(Days.today()); private set
    var now by mutableDoubleStateOf(Days.now()); private set
    val min get() = Days.minuteOf(now)
    /** Midnight, and the minutes that home counts. Nothing is drawn again before one of them changes. */
    fun clock() {
        val n = Days.now()
        val t = Days.today()
        if (t != today) { if (selected == today) selected = null; today = t; passed = emptySet() }
        if (Days.minuteOf(n) != Days.minuteOf(now) || n - now > 60000 || n < now) now = n
    }
    fun later(ms: Long, act: () -> Unit): Job? = scope?.launch { delay(ms); act() }

    // ------------------------------------------------------------ where you are
    var stack by mutableStateOf(listOf(Place("home")))
    val here get() = stack.last()
    /** Down the side there is room for every page. The bar of a phone has today and the calendar, two pages of one's own choosing, and a way to the rest. */
    val shownTabs: List<String> get() = if (side) TABS.filter { it == "home" || S.shows(it) } else listOf("home") + listOf("calendar").filter(S::shows) + (S.tabs + Settings.PICKABLE).filter(S::shows).distinct().take(2) + "more"
    val tab get() = stack.asReversed().map { if (it.name == "note") "notes" else it.name }.firstOrNull { it in TABS || !side && (it == "calendar" || it == "more") } ?: "home"
    fun go(name: String, param: String? = null) { val p = Place(name, param); if (here != p) { stack = stack + p; fresh() } }
    fun swap(name: String, param: String? = null) { stack = stack.dropLast(1) + Place(name, param); fresh(if (name == "note") "notes-list" else null) }
    fun pop() { if (stack.size > 1) { stack = stack.dropLast(1); fresh() } }
    fun select(tab: String) { if (stack.size > 1 || here.name != tab) { stack = listOf(Place(tab)); fresh() } }
    val back: (() -> Unit)? get() = if (stack.size > 1) ::pop else null
    /** Another page starts at its top, with nothing left over from the last one. */
    private fun fresh(but: String? = null) { scrolls.keys.retainAll { it == but || it == "side" }; sorting = false; armed = ""; writing = null; carry = null; targets.clear() }
    private val scrolls = HashMap<String, ScrollState>()
    fun scroll(key: String) = scrolls.getOrPut(key) { ScrollState(0) }

    fun fit(m: Mode) {
        if (m == mode) return
        mode = m
        // Turning the tablet keeps the day that was open, though it now stands beside the month.
        if (dayBeside && here.name == "day") { selected = here.param; stack = stack.dropLast(1).takeIf { l -> l.any { it.name == "home" } } ?: listOf(Place("home")) }
        if (side && (here.name == "calendar" || here.name == "more")) stack = listOf(Place("home"))
        fresh()
    }
    /** The page to show: one that was switched off, or that this arrangement has no use for, is home. */
    val page: Place get() {
        val p = if (here.name == "search" && side && stack.size > 1) stack[stack.size - 2] else here
        val n = p.name
        return if (n in Settings.KEYS && !S.shows(n) || n == "day" && dayBeside || side && (n == "calendar" || n == "more" || n == "search") || n == "focus" && timed == null) Place("home") else p
    }
    fun back() { if (touring) finish() else if (sheets.any { !it.leaving }) sheets.last { !it.leaving }.leaving = true else if (stack.size > 1) pop() else if (here.name != "home") select("home") }
    val canBack get() = touring || sheets.isNotEmpty() || stack.size > 1 || here.name != "home"

    // ------------------------------------------------------------ the day and the month that are looked at
    var selected by mutableStateOf<String?>(null)
    var turned by mutableStateOf<Pair<Int, Int>?>(null)
    var weekly by mutableStateOf(false)
    /** "month" to look around in, "week" to read, "day" by the hour. */
    var look by mutableStateOf("month")
    val shownDay get() = selected ?: today
    val view get() = turned ?: monthOf(today)
    fun chose(date: String?) { selected = if (date == today && dayBeside) null else date; if (date != null) turned = monthOf(date).takeIf { it != monthOf(today) } }
    fun openDay(date: String) { chose(date); if (!dayBeside) go("day", date) else if (here.name != "home") { stack = listOf(Place("home")); fresh() } }
    fun toToday() { selected = null; turned = null; if (dayBeside && here.name != "home") select("home") }
    fun turn(by: Int) { val d = LocalDate.of(view.first, view.second, 1).plusMonths(by.toLong()); turned = (d.year to d.monthValue).takeIf { it != monthOf(today) } }
    val cycleDays: Map<String, Boolean> by derivedStateOf {
        if (!S.shows("cycle")) emptyMap() else {
            val one = "${view.first}-${Days.two(view.second)}-01"
            Rules.cycleDays(D.periods, Rules.cycle(D.periods, S.cycleLength, today), today, minOf(Days.add(one, -7), Days.add(shownDay, -7)), maxOf(Days.add(Days.monthTo(one), 14), Days.add(shownDay, 7)))
        }
    }

    // ------------------------------------------------------------ what is open on the page
    var open by mutableStateOf(emptySet<String>())
    fun unfold(key: String) { open = if (key in open) open - key else open + key }
    /** Rows waved away today, so the card offers something else. */
    var passed by mutableStateOf(emptySet<String>())
    /** The row the "not now" choices are open for. */
    var puttingOff by mutableStateOf("")
    var sorting by mutableStateOf(false)
    var hourly by mutableStateOf(false)
    /** The task a reminder was about: marked for a few seconds when its day opens. */
    var focused by mutableStateOf<String?>(null)
    var writing by mutableStateOf<String?>(null)
    var ticking by mutableStateOf("" to false)
    var budgetView by mutableStateOf("")
    var sum by mutableStateOf("")
    var allSpends by mutableStateOf(false)
    var armed by mutableStateOf("")
    /** Asks once more in place before it goes ahead: the second press has to come within a few seconds. */
    fun sure(key: String, ask: Boolean, act: () -> Unit) { if (ask && armed != key) { armed = key; later(5000) { if (armed == key) armed = "" } } else { armed = ""; act() } }

    var carry by mutableStateOf<Carry?>(null)
    /** The days something can be dropped on, and where they are on the screen. */
    val targets = HashMap<String, Rect>()

    // ------------------------------------------------------------ over the page
    val sheets = mutableStateListOf<Sheet>()
    fun show(s: Sheet) { if (sheets.none { it.name == s.name && !it.leaving }) sheets += s }
    var notice by mutableStateOf<Notice?>(null)
    private var hush: Job? = null
    fun tell(text: String, act: String? = null, stay: Long = if (act == null) 4500 else 7000, run: (() -> Unit)? = null) { val n = Notice(text, act, run); notice = n; hush?.cancel(); hush = later(stay) { if (notice === n) notice = null } }

    var touring by mutableStateOf(false)
    var stop by mutableIntStateOf(0)
    val marks = mutableStateMapOf<String, Rect>()
    fun startTour() { select("home"); touring = true; stop = 0; notice = null }
    fun finish() { if (touring) { touring = false; store.set { copy(guideSeen = true) } } }

    /** A reminder was pressed: its day opens, with the task marked for a few seconds. */
    fun asked(date: String, task: String) { if (!Days.isDay(date)) return; if (touring) finish(); sheets.clear(); focused = task; openDay(date); later(6000) { if (focused == task) focused = null } }

    companion object {
        val TABS = listOf("home", "goals", "cycle", "budget", "notes")
        fun monthOf(d: String) = d.substring(0, 4).toInt() to d.substring(5, 7).toInt()
        fun modeOf(w: Float, h: Float) = if (w < 600) Mode.Phone else if (h < 464 && w < 1100) Mode.Low else if (w < 700) Mode.Phone else if (w < 1000) Mode.Tablet else if (w < 1280) Mode.TabletWide else if (w < 1680) Mode.Desk else Mode.Wide
    }
}
