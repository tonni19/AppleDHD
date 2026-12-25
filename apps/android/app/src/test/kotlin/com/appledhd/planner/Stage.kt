package com.appledhd.planner

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.Density
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.appledhd.planner.core.*
import org.junit.Rule
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.time.LocalDateTime
import java.time.ZoneId

/** The real app on a stage: a planner of its own, a clock that stands still, and the bars a phone has at its edges. */
abstract class Stage {
    @get:Rule val c = createAndroidComposeRule<ComponentActivity>()
    lateinit var ui: Ui
    var saved: Pair<String, ByteArray>? = null
    var given = ByteArray(0)
    fun at(iso: String) { val t = LocalDateTime.parse(iso).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli().toDouble(); Days.clock = { t } }
    fun open(look: String = "peach", big: Float = 1f, sample: Boolean = true, bars: Boolean = true, seen: Boolean = true, set: Settings.() -> Settings = { this }) {
        at("2026-12-25T14:20:00")
        val store = Store(c.activity)
        val s = Settings(look = look, guideSeen = seen).set()
        store.replace(if (sample) Sample.make(s, "2026-12-25").let { it.copy(settings = it.settings.copy(guideSeen = seen)) } else Planner(settings = s), "start"); store.settled()
        ui = Ui(c.activity, store)
        ui.files = object : Files { override fun save(name: String, kind: String, write: (OutputStream) -> String) { val o = ByteArrayOutputStream(); val said = write(o); saved = name to o.toByteArray(); ui.tell(said) }; override fun open(read: (InputStream) -> Unit) = read(ByteArrayInputStream(given)) }
        c.runOnUiThread { WindowCompat.setDecorFitsSystemWindows(c.activity.window, false) }
        c.setContent { val d = LocalDensity.current; CompositionLocalProvider(LocalDensity provides Density(d.density, big)) { ui.Shell() } }
        if (bars) c.runOnUiThread { val d = c.activity.resources.displayMetrics.density; ViewCompat.dispatchApplyWindowInsets(c.activity.window.decorView, WindowInsetsCompat.Builder().setInsets(WindowInsetsCompat.Type.statusBars(), Insets.of(0, (32 * d).toInt(), 0, 0)).setInsets(WindowInsetsCompat.Type.navigationBars(), Insets.of(0, 0, 0, (20 * d).toInt())).build()) }
        c.waitForIdle()
    }
    fun act(f: Ui.() -> Unit) { c.runOnUiThread { ui.f() }; c.waitForIdle(); c.mainClock.advanceTimeBy(700); c.waitForIdle() }
    fun shot(name: String) {
        c.waitForIdle(); val v = c.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); c.runOnUiThread { v.draw(android.graphics.Canvas(b)) }
        val dir = File(System.getProperty("shots")!!).apply { mkdirs() }; File(dir, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
