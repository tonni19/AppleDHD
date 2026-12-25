package com.appledhd.planner

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import androidx.compose.runtime.LaunchedEffect
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

class MainActivity : ComponentActivity(), Files {
    private lateinit var ui: Ui
    private var write: ((OutputStream) -> String)? = null
    private var read: ((InputStream) -> Unit)? = null
    private val picture = registerForActivityResult(CreateDocument("image/png"), ::put)
    private val backup = registerForActivityResult(CreateDocument("application/json"), ::put)
    private val open = registerForActivityResult(OpenDocument()) { from ->
        val f = read; read = null
        if (from != null) try { contentResolver.openInputStream(from)?.use { s -> f?.invoke(s) ?: ui.tell("please choose the file once more") } ?: throw IOException("nothing there") } catch (e: IOException) { log(e); ui.tell("that file could not be read, so nothing was changed") } catch (e: SecurityException) { log(e); ui.tell("that file could not be read, so nothing was changed") }
    }
    private val ask = registerForActivityResult(RequestPermission()) { Remind.sync(applicationContext) }
    private val consent = registerForActivityResult(StartIntentSenderForResult()) { r ->
        val cloud = Cloud.of(this)
        val answer = if (r.resultCode == RESULT_OK) Play.end(this, r.data) else null
        val pass = answer?.let(Play::granted)
        if (pass != null) cloud.enter(pass) else if (answer == null) cloud.asking(false) else cloud.refused("the box for appledhd's own folder in google drive was not ticked, so there is nowhere to keep the planner. try again and tick it")
    }
    private fun signIn() {
        val cloud = Cloud.of(this)
        cloud.asking(true)
        lifecycleScope.launch { try { Play.begin(this@MainActivity) { consent.launch(IntentSenderRequest.Builder(it).build()) }?.let(cloud::enter) } catch (e: IOException) { log(e); cloud.refused("google could not be reached. try again in a moment") } }
    }
    private fun put(to: Uri?) {
        val f = write; write = null
        if (to == null || f == null) return
        lifecycleScope.launch { ui.tell(withContext(Dispatchers.IO) { try { contentResolver.openOutputStream(to, "wt")?.use(f) ?: throw IOException("no place to write") } catch (e: IOException) { log(e); "it could not be saved there. try another folder?" } catch (e: SecurityException) { log(e); "it could not be saved there. try another folder?" } }) }
    }
    private fun away() = ui.tell("this device has no app to choose files with")
    override fun save(name: String, kind: String, write: (OutputStream) -> String) { this.write = write; try { (if (kind == "image/png") picture else backup).launch(name) } catch (e: android.content.ActivityNotFoundException) { log(e); away() } }
    // A backup that came through a chat app often says it is something else, so any file may be tried.
    override fun open(read: (InputStream) -> Unit) { this.read = read; try { open.launch(arrayOf("*/*")) } catch (e: android.content.ActivityNotFoundException) { log(e); away() } }

    override fun onCreate(state: Bundle?) {
        installSplashScreen()
        super.onCreate(state)
        enableEdgeToEdge(SystemBarStyle.light(0, 0), SystemBarStyle.light(0, 0))
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        ui = Ui(this, Store.of(this)).also { u ->
            u.files = this
            u.cloud = Cloud.of(this).also { it.held = { ui.carry != null } }
            u.signIn = ::signIn
            u.buzz = { if (u.S.haptics) window.decorView.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY) }
            u.askPermission = { if (Remind.mayAsk(this)) { ask.launch(Manifest.permission.POST_NOTIFICATIONS); true } else false }
        }
        setContent { ui.Shell(); LaunchedEffect(Unit) { Updates.start(ui); if (state == null) asked(intent) }; Updates.answer?.let { LaunchedEffect(it) { ui.tell(it); Updates.answer = null } }; ui.cloud?.said?.let { LaunchedEffect(it) { ui.tell(it); ui.cloud?.said = null } } }
        Remind.sync(applicationContext)
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); asked(intent) }
    private fun asked(i: Intent?) { val p = i?.data?.takeIf { it.scheme == "appledhd" }?.schemeSpecificPart?.split('/') ?: return; if (p.size == 3 && p[0] == "day") { if (p[2] == "goal") ui.select("goals") else ui.asked(p[1], p[2]) } }
    override fun onResume() { super.onResume(); ui.clock(); Cloud.of(this).front(true) }
    override fun onStop() { ui.store.flush(); Cloud.of(this).front(false); super.onStop() }

    /** The keys of the Windows app, for a tablet with a keyboard. They come here only when no field wanted them. */
    override fun onKeyDown(code: Int, e: KeyEvent): Boolean {
        if (e.repeatCount > 0 || e.isAltPressed || ui.touring || ui.sheets.isNotEmpty()) return super.onKeyDown(code, e)
        if (e.isCtrlPressed) when (code) { KeyEvent.KEYCODE_F, KeyEvent.KEYCODE_K -> ui.go("search"); KeyEvent.KEYCODE_N -> ui.editTask(null, ui.addTo); KeyEvent.KEYCODE_Z -> ui.store.takeBack(); else -> return super.onKeyDown(code, e) }
        else when (code) {
            KeyEvent.KEYCODE_N -> ui.editTask(null, ui.addTo); KeyEvent.KEYCODE_SLASH -> ui.go("search"); KeyEvent.KEYCODE_COMMA -> ui.go("settings"); KeyEvent.KEYCODE_T -> ui.toToday(); KeyEvent.KEYCODE_ESCAPE -> ui.back()
            KeyEvent.KEYCODE_M -> { ui.weekly = false; ui.look = "month" }; KeyEvent.KEYCODE_W -> { ui.weekly = true; ui.look = "week" }
            in KeyEvent.KEYCODE_1..KeyEvent.KEYCODE_9 -> ui.shownTabs.getOrNull(code - KeyEvent.KEYCODE_1)?.let(ui::select)
            else -> return super.onKeyDown(code, e)
        }
        return true
    }
}
