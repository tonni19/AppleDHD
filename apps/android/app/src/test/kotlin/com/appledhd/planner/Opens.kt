package com.appledhd.planner

import android.content.Intent
import android.net.Uri
import android.os.Looper
import android.view.KeyEvent
import com.appledhd.planner.core.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The window itself: it opens, a reminder leads to its day, keys work, and what was done is on disk once it is left. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], qualifiers = "w411dp-h891dp-hdpi")
class Opens {
    @Test fun window() {
        val app = RuntimeEnvironment.getApplication()
        val s = Store.of(app); val today = Days.today()
        s.replace(Planner(settings = Settings(guideSeen = true)).addTask("a", Draft(title = "gym", date = Days.add(today, 1), time = "18:00"), today), "x")
        val a = Robolectric.buildActivity(MainActivity::class.java, Intent(Intent.ACTION_VIEW, Uri.parse("appledhd:day/${Days.add(today, 1)}/a"))).setup()
        shadowOf(Looper.getMainLooper()).idle()
        val ui = MainActivity::class.java.getDeclaredField("ui").apply { isAccessible = true }.get(a.get()) as Ui
        assertEquals("day", ui.here.name); assertEquals(Days.add(today, 1), ui.here.param); assertEquals("a", ui.focused)
        a.newIntent(Intent(Intent.ACTION_VIEW, Uri.parse("appledhd:day/not-a-day/a"))); assertEquals("day", ui.here.name)
        a.get().onKeyDown(KeyEvent.KEYCODE_COMMA, KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_COMMA)); assertEquals("settings", ui.here.name)
        s.act { toggleTask("a", Days.add(today, 1)) }
        a.pause().stop()
        assertTrue(Store(app).data.tasks.single().done)
        a.destroy()
    }
}
