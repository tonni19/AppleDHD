package com.appledhd.planner

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS
import android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM
import android.provider.Settings.EXTRA_APP_PACKAGE
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.appledhd.planner.core.*
import com.appledhd.planner.core.Settings
import java.io.InputStream
import java.io.OutputStream
import kotlin.math.roundToInt

// Settings, and everything that goes in or out as a file.

/** Asks Android where to put a file, or for one. The activity does the asking; a test does without. */
interface Files { fun save(name: String, kind: String, write: (OutputStream) -> String); fun open(read: (InputStream) -> Unit) }

private val CURRENCIES = listOf(Triple("৳", "taka", "taka"), Triple("₹", "indian rupee", "rupee"), Triple("$", "dollar", "dollar"), Triple("€", "euro", "euro"), Triple("£", "pound", "pound"), Triple("¥", "yen or yuan", "yen"), Triple("₦", "naira", "naira"), Triple("₨", "rupee", "rs"))

private class Rows { val all = mutableListOf<@Composable () -> Unit>(); fun row(r: @Composable () -> Unit) { all += r } }
@Composable private fun Group(build: Rows.() -> Unit) = Column(Modifier.fillMaxWidth().sticker(C.paper, 20)) { for ((i, r) in Rows().apply(build).all.withIndex()) { if (i > 0) Box(Modifier.fillMaxWidth().height(2.dp).background(C.hair)); r() } }
@Composable private fun Item(title: String, hint: String? = null, m: Modifier = Modifier, lead: (@Composable () -> Unit)? = null, end: @Composable () -> Unit = {}) = Across(12, m.fillMaxWidth().heightIn(58.dp).padding(14.dp, 7.dp, 13.dp, 8.dp)) { lead?.invoke(); Down(0, Modifier.weight(1f)) { T(title, F.Strong, 15, C.word, wrap = true, tall = 1.3f); if (hint != null) Aside(hint, 15, wrap = true) }; end() }
@Composable private fun Badge(icon: String, bg: Color, ink: Color) = Box(Modifier.size(38.dp).sticker(bg, 14), Alignment.Center) { Sign(icon, 17, ink, weight = 2.6f) }
@Composable private fun Does(title: String, hint: String, icon: String, bg: Color, ink: Color, act: () -> Unit) = Item(title, hint, Modifier.tap(null, quiet = true, radius = 17, act = act)) { Badge(icon, bg, ink) }
@Composable private fun Part(head: String, says: String? = null, body: @Composable () -> Unit) = Column { Section(head); if (says != null) Aside(says, m = Modifier.padding(bottom = 9.dp), wrap = true); body() }

/** Opens a page of Android's own settings. Older or altered systems lack some of them; the app's own page is there on all. */
private fun Ui.visit(i: Intent) = try { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: android.content.ActivityNotFoundException) { log(e); context.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }

/** A tiny page in the colours it offers, so the choice is made by looking and not by a name. */
@Composable private fun Ui.Swatch(l: Look, m: Modifier) {
    val on = S.look == l.name
    val bit: @Composable (Color, Int, Modifier) -> Unit = { c, tall, w -> Box(w.height(tall.dp).background(c, RoundedCornerShape((tall / 2.5).dp))) }
    Down(6, m.tap(l.name, chosen = on, radius = 17) { store.set { copy(look = l.name) } }, Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().height(78.dp).sticker(l.wall, 17, 2.5, ink = if (on) C.ink else C.edge)) {
            Column(Modifier.padding(9.dp, 9.dp, 9.dp, 0.dp).fillMaxWidth().requiredHeight(90.dp).offset(y = 6.dp).sticker(l.card, 11, 2, ink = l.ink).padding(7.dp), Arrangement.spacedBy(7.dp)) { bit(l.title, 6, Modifier.width(44.dp)); Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) { bit(l.red, 15, Modifier.weight(1.4f)); bit(l.lit, 15, Modifier.weight(1f)) }; bit(l.sunk, 6, Modifier.fillMaxWidth()) }
        }
        Across(5) { if (on) Sign("check", 13, C.title, weight = 3.4f); T(l.name, if (on) F.Show else F.Soft, 14, if (on) C.title else C.said) }
    }
}
@Composable private fun Slide(value: Int, most: Int, name: String, to: (Int) -> Unit) {
    val put by rememberUpdatedState(to)
    val red = C.red; val hair = C.hair; val paper = C.paper; val line = C.edge
    fun at(x: Float, w: Float, k: Float) = ((x - k) / (w - 2 * k) * most / 2).roundToInt().coerceIn(0, most / 2) * 2
    Canvas(Modifier.fillMaxWidth().height(46.dp).semantics { contentDescription = name; progressBarRangeInfo = ProgressBarRangeInfo(value.toFloat(), 0f..most.toFloat(), most / 2 - 1); setProgress { put((it / 2).roundToInt() * 2); true } }
        .pointerInput(Unit) { detectTapGestures { put(at(it.x, size.width.toFloat(), 13.dp.toPx())) } }.pointerInput(Unit) { detectHorizontalDragGestures { c, _ -> c.consume(); put(at(c.position.x, size.width.toFloat(), 13.dp.toPx())) } }) {
        val k = 13.dp.toPx(); val y = size.height / 2; val t = 6.dp.toPx(); val x = k + (size.width - 2 * k) * value / most
        drawRoundRect(hair, Offset(k, y - t / 2), Size(size.width - 2 * k, t), CornerRadius(t)); drawRoundRect(red, Offset(k, y - t / 2), Size(x - k, t), CornerRadius(t))
        drawCircle(line, k, Offset(x, y)); drawCircle(paper, k - 2.dp.toPx(), Offset(x, y)); drawCircle(red, k * 0.5f, Offset(x, y))
    }
}

@Composable fun Ui.SettingsPage() {
    val full = !D.empty
    val k = Rules.streak(D.activeDays, today)
    fun Rows.asks(key: String, title: String, hint: String, icon: String, bg: Color, ink: Color, act: () -> Unit) = row { Does(if (armed == key) "press again to go ahead" else title, if (armed == key) (if (cloud?.on == true) "it takes the place of what you have now, on every device" else "it takes the place of everything you have now") else hint, icon, bg, ink) { sure(key, full, act) } }
    val use: @Composable () -> Unit = { Part("what you use", "hide what you do not use. it leaves home and the menu, and nothing in it is deleted.") { Group {
        for (x in Settings.KEYS) row { Item(Settings.label(x)) { Switch(S.shows(x), "show ${Settings.label(x)}") { store.quiet { toggleSection(x) } } } }
        row { Item("daily streak", if (S.streak) "${many(k.current, "day")} · best ${k.best}. a day off now and then does not end it" else "your days are still counted", lead = { Art(if (S.streak) flameOf(k) else "flame-out", 34) }) { Switch(S.streak, "daily streak") { v -> store.set { copy(streak = v) } } } }
    } } }
    val help: @Composable () -> Unit = { Part("help") { Group { row { Does("take the tour again", "a quick walk around the app, one step at a time", "info", C.pale, C.said) { startTour() } } } } }
    val day: @Composable () -> Unit = { Part("your day", "used when the app looks for free time. it only ever suggests.") { Group {
        row { Item("starts at") { TimeField(S.dayStart, "your day starts at", Modifier.width(140.dp), tall = 44) { t -> if (t != null && t < S.dayEnd) store.set { copy(dayStart = t) } else tell("the day has to start before it ends") } } }
        row { Item("ends at") { TimeField(S.dayEnd, "your day ends at", Modifier.width(140.dp), tall = 44) { t -> if (t != null && t > S.dayStart) store.set { copy(dayEnd = t) } else tell("the day has to end after it starts") } } }
        row { Item("planned work a day", "no day gets more than this") { Choice("planned work a day", S.dailyLimit, (listOf(60, 120, 180, 240, 360) + S.dailyLimit).distinct().sorted().map { it to Days.howLong(it) }) { v -> store.set { copy(dailyLimit = v) } } } }
        row { Item("easiest to focus") { Choice("when it is easiest to focus", S.bestTime, listOf(null to "no preference", "morning" to "mornings", "afternoon" to "afternoons", "evening" to "evenings")) { v -> store.set { copy(bestTime = v) } } } }
        row { Down(8, Modifier.padding(14.dp, 10.dp, 13.dp, 13.dp)) { T("rest days", F.Strong, 15, C.word); Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) { for (i in 0..6) { val d = (i + S.weekStart) % 7; val on = d in S.restDays; Pill(Days.SHORT[d], on, Modifier.weight(1f), 42, 13, Days.LONG[d], true, Green.soft, Green.ink) { store.set { copy(restDays = if (on) restDays - d else (restDays + d).sorted()) } } } } } }
    } } }
    val menu: @Composable () -> Unit = { Part("your menu", "today and the calendar are always there. pick two more, the rest wait under more.") { Down(8) { for (two in Settings.PICKABLE.filter(S::shows).chunked(2)) Across(8) { for (t in two) Pill(t, t in S.tabs, Modifier.weight(1f), 46, 14.5) { if (t !in S.tabs) store.set { copy(tabs = (tabs + t).takeLast(2)) } }; if (two.size == 1) Spacer(Modifier.weight(1f)) } } } }
    val look: @Composable () -> Unit = { Part("look") { Group {
        row { Down(9, Modifier.padding(14.dp, 11.dp, 14.dp, 12.dp)) { T("colours", F.Strong, 15, C.word); Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) { for (l in Look.all) Swatch(l, Modifier.weight(1f)) } } }
        val clear = ((1 - S.cardOpacity) * 100).roundToInt()
        row { Column(Modifier.padding(14.dp, 9.dp, 13.dp, 4.dp)) { Across(10) { Down(0, Modifier.weight(1f)) { T("see-through cards", F.Strong, 15, C.word); Aside("higher lets more of the wall show through", 15, wrap = true) }; Chip("$clear%", C.sunk, C.said, 12.5) }; Slide(clear, 60, "see-through cards") { v -> store.set { copy(cardOpacity = round2(1 - v / 100.0)) } } } }
        row { Item("show artwork", "turn off for a plain painted background") { Switch(S.artworkEnabled, "show artwork") { v -> store.set { copy(artworkEnabled = v) } } } }
        row { Item("a small tap in the hand", "when you tick something off") { Switch(S.haptics, "a small tap in the hand") { v -> store.set { copy(haptics = v) }; buzz() } } }
        row { Item("week starts on", "calendars and weekly totals follow this") { Choice("week starts on", S.weekStart, Days.LONG.withIndex().map { it.index to it.value }) { v -> store.set { copy(weekStart = v) } } } }
    } } }
    val ahead: @Composable () -> Unit = { Part("upcoming") { Group { row { Down(9, Modifier.padding(14.dp, 10.dp, 13.dp, 13.dp)) { Down(0) { T("show tasks due within", F.Strong, 15, C.word); Aside("how far ahead the upcoming list on home looks", 15, wrap = true) }; Flow(7) { for ((n, name) in listOf(7 to "7 days", 14 to "2 weeks", 30 to "30 days", 60 to "2 months")) Pill(name, S.upcomingDays == n, bg = Gold.soft, ink = Gold.ink) { store.set { copy(upcomingDays = n) } } } } } } } }
    val money: @Composable () -> Unit = { Part("money") { Group { row { Down(10, Modifier.padding(14.dp, 10.dp, 13.dp, 13.dp)) {
        T("currency", F.Strong, 15, C.word)
        Down(4) { for (four in CURRENCIES.chunked(if (side) 8 else 4)) Row(Modifier.fillMaxWidth()) { for ((sign, name, coin) in four) { val on = S.currency == sign; Box(Modifier.weight(1f), Alignment.Center) { Box(Modifier.tap(name, chosen = on, radius = 17) { store.set { copy(currency = sign) } }.size(56.dp).sticker(if (on) C.redSoft else Color.Transparent, 17, if (on) 2.5 else 0, ink = C.ink), Alignment.Center) { Art(coin, 44) } } } } }
        var own by remember(S.currency) { mutableStateOf(S.currency) }
        Across(12) { Aside("not here? type your own", m = Modifier.weight(1f)); Field(own, "", "custom currency symbol", Modifier.width(92.dp), 46, align = TextAlign.Center) { t -> if (t.length <= 3) { own = t; if (t.isNotBlank()) store.set { copy(currency = t.trim()) } } } }
    } } } } }
    val alerts: @Composable () -> Unit = { Part("alerts") { Group {
        val blocked = S.notifications && !Remind.allowed(context)
        row { Item("task reminders", "they come even while appledhd is closed") { Switch(S.notifications, "task reminders") { v -> store.set { copy(notifications = v) }; if (v) askForReminders() } } }
        if (blocked) row { Does("android is holding them back", "notifications are off for appledhd. tap to allow them.", "bell", Gold.soft, Gold.ink) { if (Remind.mayAsk(context) && askForReminders()) Unit else visit(Intent(ACTION_APP_NOTIFICATION_SETTINGS).putExtra(EXTRA_APP_PACKAGE, context.packageName)) } }
        if (S.notifications && Build.VERSION.SDK_INT >= 31 && !(context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()) row { Does("reminders on the dot", "android is letting them run a few minutes late. tap to allow exact timing.", "clock", Gold.soft, Gold.ink) { visit(Intent(ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}"))) } }
        if (S.notifications) row { Item("usual reminder", "what a new task with a time starts with") { Choice("usual reminder", S.remindBy, listOf(null to "none", 0 to "at the time", 5 to "5 min before", 10 to "10 min before", 30 to "30 min before", 60 to "1 hour before").let { l -> if (l.any { it.first == S.remindBy }) l else l + (S.remindBy to "${S.remindBy} min before") }) { v -> store.set { copy(remindBy = v) } } } }
    } } }
    val fresh: @Composable () -> Unit = { if (Updates.can(context)) Part("new versions") { Group {
        row { NewVersion() }
        row { Item("look for them by itself", "from github, over wi-fi. it asks for the newest version and sends nothing about you") { Switch(Updates.auto, "look for new versions by itself") { Updates.auto = it; if (it) Updates.look(this@SettingsPage, true) } } }
        if (Updates.lines(context, false).isNotEmpty()) row { Does("what is new in ${BuildConfig.VERSION_NAME}", "the changes, in a few lines", "note", C.pale, C.said) { news(false) } }
    } } }
    val safe: @Composable () -> Unit = { Part("your data", if (cloud?.on == true) "appledhd keeps everything on this device, and a copy in your own google drive. nobody else gets it." else "appledhd keeps everything on this device and sends it nowhere. keep a backup somewhere safe.") { Down(13) {
        Group {
            row { Does("back up to a file", "saves every task, goal, note and record", "download", Green.soft, Green.ink) { backUp() } }
            asks("restore", "restore from a backup", "from this app, the website or your computer", "upload", Plum.soft, Plum.ink) { restore() }
            asks("sample", "load sample data", "fills the app with an example week to explore", "refresh", Gold.soft, Gold.ink) { store.replace(Sample.make(S, today), "sample data loaded"); selected = null; turned = null }
            row { Does("go back to an earlier day", "a copy is kept of each of the last ten days you used it", "undo", C.pale, C.said) { goBack() } }
        }
        val hot = armed == "erase"
        Big(if (hot && cloud?.on == true) "press again to erase it on every device" else if (hot) "press again to erase it all" else "erase everything", if (hot) Danger.ink else Danger.soft, if (hot) Color.White else Danger.ink, Modifier.fillMaxWidth(), 52, 15, "trash") { sure("erase", true) { store.replace(Planner(settings = S.copy(pinnedNote = null)), "everything erased"); selected = null; turned = null } }
        Aside("appledhd ${BuildConfig.VERSION_NAME} · your planner, on your device", 15, m = Modifier.fillMaxWidth(), align = TextAlign.Center)
    } } }
    val devices: @Composable () -> Unit = { cloud?.takeIf { it.can }?.let { c -> Part("your devices", if (c.on) "what you change on one is on the others a moment later. it goes through your own google drive, in a folder only appledhd can open." else "sign in with google on each of them, and they share one planner. it is kept in your own google drive, in a folder only appledhd can open.") { Together(c, armed == "uncloud") { sure("uncloud", true) { c.delete() } } } } }
    Screen("settings", C.card, { Header("settings", null, Plain, back, "settings") }) {
        if (side) Beside(28, 1040, 1f to { Down(20) { devices(); use(); help(); fresh(); safe() } }, 1f to { Down(20) { day(); look(); ahead(); money(); alerts() } })
        else Down(20) { devices(); use(); help(); day(); menu(); look(); ahead(); money(); alerts(); fresh(); safe() }
    }
}
/** Whether the devices share a planner, and what can be done about it. */
@Composable private fun Ui.Together(c: Cloud, hot: Boolean, delete: () -> Unit) {
    fun ago(t: Double): String { val m = ((now - t) / 60000).toInt(); return if (m < 1) "just now" else if (m < 60) "$m min ago" else if (m < 1440) "${many(m / 60, "hour")} ago" else "${many(m / 1440, "day")} ago" }
    Group {
        if (c.state == "asking") row { Item("asking google", "it wants to know whether appledhd may keep your planner in its own folder") { ChipBtn("never mind", C.pale, C.said) { c.asking(false) } } }
        else if (!c.on) row { Item("not signed in", c.why.ifEmpty { "your planner is only on this device" }) { ChipBtn("sign in with google", C.red, C.onRed) { signIn() } } }
        else {
            val bad = c.state == "failed"
            row { Item(c.email, if (c.state == "busy") "syncing now" else if (bad) c.why else "up to date" + (c.last?.let { ", ${ago(it)}" } ?: ""), lead = { Badge("check", if (bad) C.pale else Green.soft, if (bad) C.said else Green.ink) }) { ChipBtn("sync now", C.pale, C.said) { c.look() } } }
            for (d in c.devices) row { Item(d.name, if (d.here) "this device" else "last wrote something ${ago(d.seen)}") }
            row { Does("sign out on this device", "your planner stays here, and on your other devices", "undo", C.pale, C.said) { c.signOut() } }
            row { Does(if (hot) "press again to delete it" else "delete the copy in google drive", if (hot) "all your devices stop syncing. each keeps the planner it has" else "for when you want to stop syncing altogether", "trash", Danger.soft, Danger.ink, delete) }
        }
    }
}
/** Where a new version stands, with the one thing that can be done about it. */
@Composable private fun Ui.NewVersion() {
    val n = Updates.next
    val here = BuildConfig.VERSION_NAME
    val go: @Composable (String, Boolean, () -> Unit) -> Unit = { text, main, act -> ChipBtn(text, if (main) C.red else C.pale, if (main) C.onRed else C.said, act = act) }
    when (Updates.state) {
        "looking" -> Item("you have version $here", "looking for a newer one")
        "coming" -> Down(8, Modifier.padding(14.dp, 12.dp, 14.dp, 14.dp)) { Across(10) { T("version $n is on its way", F.Strong, 15, C.word, Modifier.weight(1f)); Aside("${(Updates.part * 100).toInt()}%") }; Bar((Updates.part * 100).toInt(), Green.color, 13, bg = Green.soft) }
        "ready" -> Item("version $n is ready", "android asks once more before it goes in. your planner stays") { go("put it in", true) { Updates.install(this) } }
        "found" -> Item("version $n is out", "you have $here") { go("get it", true) { Updates.look(this, true, true) } }
        "failed" -> Item("you have version $here", "${Updates.why}. it is tried again later") { go("try now", false) { Updates.look(this, true, true) } }
        "none" -> Item("you have version $here", "that is the newest one") { go("look again", false) { Updates.look(this, true, true) } }
        else -> Item("you have version $here") { go("look for a newer one", false) { Updates.look(this, true, true) } }
    }
}
fun Ui.news(waiting: Boolean) = show(Sheet("news", "what is new in ${if (waiting) Updates.next else BuildConfig.VERSION_NAME}", "logo", foot = { s -> First("nice", Modifier.weight(1f)) { s.leaving = true } }) { Down(10) { for (l in Updates.lines(context, waiting)) Across(10, up = Alignment.Top) { Dot(8, C.red, Modifier.offset(y = 7.dp)); T(l, F.Text, 15, C.word, wrap = true, tall = 1.45f) } } })

// ------------------------------------------------------------ files
fun Ui.backUp() = files.save("appledhd-backup-$today.json", "application/json") { it.write(Saved.write(D, true).toByteArray()); "backup saved" }
fun Ui.restore() = files.open { from ->
    val text = from.readNBytesUpTo(50_000_000)
    val d = text?.let { Saved.read(it.toString(Charsets.UTF_8)) }
    if (d == null) tell("that file is not an appledhd backup, so nothing was changed") else { selected = null; turned = null; store.replace(d, "restored from backup") }
}
/** The whole of it, or nothing when it is larger than any planner could be. */
private fun InputStream.readNBytesUpTo(most: Int): ByteArray? { val out = java.io.ByteArrayOutputStream(); val b = ByteArray(1 shl 16); while (true) { val n = read(b); if (n < 0) return out.toByteArray(); out.write(b, 0, n); if (out.size() > most) return null } }
/** The planner as it was on one of the last ten days. What is there now can be had back with undo. */
private fun Ui.goBack() {
    val l = store.earlier()
    if (l.isEmpty()) { tell("no copies yet. the first one is made tomorrow"); return }
    show(Sheet("earlier", "go back to an earlier day", "calendar", foot = { s -> Cancel("never mind", Modifier.weight(1f)) { s.leaving = true } }) { s ->
        Hint("your planner becomes what it was at the end of that day. you can undo it right after.")
        Down(8) { for ((d, was) in l) { val day = if (Days.between(d, today) < 7) Days.word(d, today) else Say.day(d, today); Lay(radius = 16, pad = PaddingValues(13.dp, 6.dp, 9.dp, 7.dp), lifted = false) { Across(10) { Down(0, Modifier.weight(1f)) { T(day, F.Strong, 15, C.word); Aside("${many(was.tasks.size, "task")}, ${many(was.lists.size, "note")}", 15) }; ChipBtn("go back", C.pale, C.said, name = "go back to $day") { s.leaving = true; selected = null; turned = null; store.replace(was, "back to $day") } } } } }
    })
}
