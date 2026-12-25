package com.appledhd.planner

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.appledhd.planner.core.*

/** The reminders. Android wakes the app for the next one only; when it has rung, the one after it is set, so nothing has to run in between. */
object Remind {
    private const val TASKS = "tasks"
    private const val TIMER = "timer"
    private const val AHEAD = 45
    private const val MOST = 40
    /** What rang while the phone was off is only worth saying for half a day. */
    private const val STALE = 12 * 3600000.0
    private fun book(c: Context) = c.getSharedPreferences("remind", Context.MODE_PRIVATE)
    private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    private fun name(r: Reminder) = "${r.key}|${r.at.toLong()}"

    /** What is to come, with what was put off by hand and the end of a running timer. */
    private fun all(d: Planner, c: Context, from: Double): List<Reminder> {
        if (!d.settings.notifications) return emptyList()
        val later = book(c).getStringSet("later", null).orEmpty().mapNotNull { x -> val (at, date, id) = x.split('|', limit = 3); d.tasks.firstOrNull { it.id == Rules.rowId(id).first }?.let { Reminder("later:$id", it.id, date, it.title, "ten minutes later, as you asked.", at.toDouble()) } }
        val w = d.timer
        val up = if (w?.taskId != null && w.minutes != null) d.tasks.firstOrNull { it.id == Rules.rowId(w.taskId!!).first }?.let { Reminder("timer", it.id, w.date ?: Days.today(), "time is up", "${it.title}: carry on, or call it done?", w.startedAt + w.minutes!! * 60000.0) } else null
        return (Rules.reminders(d.tasks, from, AHEAD) + later.filter { it.at > from } + listOfNotNull(up?.takeIf { it.at > from })).sortedBy { it.at }
    }

    /** After every change, after a restart and after each one that rang. */
    fun sync(c: Context) {
        val d = Store.of(c).data
        val now = Days.now()
        val was = book(c).getStringSet("set", null).orEmpty()
        // One that was due a moment ago and has not been said yet keeps its place; one that was already past when it was made never gets one.
        val late = all(d, c, now - STALE).filter { it.at <= now && name(it) in was }
        if (late.isNotEmpty()) { show(c, d, late) }
        val next = all(d, c, now).take(MOST)
        book(c).edit().putStringSet("set", next.map(::name).toSet()).putStringSet("later", book(c).getStringSet("later", null).orEmpty().filter { it.substringBefore('|').toDouble() > now }.toSet()).apply()
        val ring = PendingIntent.getBroadcast(c, 1, Intent(c, Bell::class.java).setAction("ring"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val first = next.firstOrNull()
        if (first == null) alarms(c).cancel(ring)
        else try { if (Build.VERSION.SDK_INT < 31 || alarms(c).canScheduleExactAlarms()) alarms(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, first.at.toLong(), ring) else alarms(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, first.at.toLong(), ring) } catch (e: SecurityException) { log(e) }
        running(c, d)
    }

    // ------------------------------------------------------------ showing them
    fun allowed(c: Context) = NotificationManagerCompat.from(c).areNotificationsEnabled()
    fun mayAsk(c: Context) = Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    private fun channels(c: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val to = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        // The first Android app had channels of its own, and they would stay in the phone's settings for good.
        to.notificationChannels.filter { it.id != TASKS && it.id != TIMER }.forEach { to.deleteNotificationChannel(it.id) }
        to.createNotificationChannel(NotificationChannel(TASKS, "task reminders", NotificationManager.IMPORTANCE_HIGH).apply { description = "what you asked to be reminded of" })
        to.createNotificationChannel(NotificationChannel(TIMER, "running timer", NotificationManager.IMPORTANCE_LOW).apply { description = "the time left, while a timer runs"; setShowBadge(false) })
    }
    private fun open(c: Context, date: String, task: String) = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.parse("appledhd:day/$date/$task")).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun does(c: Context, what: String, date: String, task: String) = PendingIntent.getBroadcast(c, 0, Intent(c, Bell::class.java).setAction(what).setData(Uri.parse("appledhd:$what/$date/$task")), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun make(c: Context, channel: String, title: String, body: String) = NotificationCompat.Builder(c, channel).setSmallIcon(R.drawable.ic_stat_icon).setColor(0xFFC8432F.toInt()).setContentTitle(title).setContentText(body).setStyle(NotificationCompat.BigTextStyle().bigText(body)).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
    private fun put(c: Context, tag: String, n: Notification) { if (!allowed(c)) return; channels(c); @SuppressLint("MissingPermission") try { NotificationManagerCompat.from(c).notify(tag, 1, n) } catch (e: SecurityException) { log(e) } }
    fun clear(c: Context, tag: String) = NotificationManagerCompat.from(c).cancel(tag, 1)

    private fun show(c: Context, d: Planner, l: List<Reminder>) {
        for (r in l) {
            val task = d.tasks.firstOrNull { it.id == r.taskId } ?: continue
            val timer = r.key == "timer"
            val row = if (timer) d.timer?.taskId ?: task.id else task.id
            val n = make(c, TASKS, r.title, r.body).setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER).setDefaults(NotificationCompat.DEFAULT_ALL).setAutoCancel(true).setWhen(r.at.toLong()).setShowWhen(true).setContentIntent(open(c, r.date, task.id))
            if (!task.fixed) n.addAction(0, "done", does(c, "done", r.date, row))
            n.addAction(0, if (timer) "5 more minutes" else "in 10 minutes", does(c, if (timer) "longer" else "later", r.date, row))
            put(c, "task ${task.id}", n.build())
        }
    }
    /** While a timer runs, the time left stands among the notifications. Android counts it down by itself. */
    private fun running(c: Context, d: Planner) {
        val w = d.timer
        val end = w?.minutes?.let { w.startedAt + it * 60000.0 }
        val name = w?.goalId?.let { g -> d.goals.firstOrNull { it.id == g }?.name } ?: w?.taskId?.let { t -> d.tasks.firstOrNull { it.id == Rules.rowId(t).first }?.title }
        if (w == null || name == null || end != null && end <= Days.now()) { clear(c, TIMER); return }
        val n = make(c, TIMER, name, "you are on it").setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setUsesChronometer(true).setShowWhen(true).setWhen((end ?: w.startedAt).toLong()).setContentIntent(open(c, w.date ?: Days.today(), w.taskId?.let { Rules.rowId(it).first } ?: "goal"))
        if (end != null) { if (Build.VERSION.SDK_INT >= 24) n.setChronometerCountDown(true); n.setTimeoutAfter((end - Days.now()).toLong()) }
        if (w.taskId != null) n.addAction(0, "done", does(c, "done", w.date ?: Days.today(), w.taskId!!))
        n.addAction(0, "stop here", does(c, "stop", w.date ?: Days.today(), "timer"))
        put(c, TIMER, n.build())
    }

    fun heard(c: Context, what: String?, address: Uri?) {
        val store = Store.of(c)
        val (_, date, id) = (address?.schemeSpecificPart?.split('/', limit = 3)?.takeIf { it.size == 3 && Days.isDay(it[1]) }) ?: listOf("", "", "")
        when (what) {
            "done" -> { val on = Rules.on(store.data.tasks, date).firstOrNull { it.id == id }; if (on != null && !on.done) store.act { (if (timer?.taskId == id) stopTimer(Days.now()) else this).toggleTask(id, on.date) }; clear(c, "task ${Rules.rowId(id).first}") }
            "later" -> { book(c).edit().putStringSet("later", book(c).getStringSet("later", null).orEmpty() + "${Days.now().toLong() + 600000}|$date|$id").apply(); clear(c, "task ${Rules.rowId(id).first}") }
            "longer" -> { store.act { extendTimer(5, Days.now()) }; clear(c, "task ${Rules.rowId(id).first}") }
            "stop" -> store.act { stopTimer(Days.now()) }
        }
        store.flush()
        sync(c)
    }
}

/** What Android calls: a reminder is due, one of its buttons was pressed, or the phone or its clock started over. */
class Bell : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = Remind.heard(c.applicationContext, i.action, i.data) }
