package com.appledhd.planner

import android.accounts.Account
import android.app.Activity
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.Scope
import com.google.android.gms.tasks.Task
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** The permission for the app's own folder in Drive, handed out by Android's Google services. The app sees no password and keeps no key of its own. */
class Play(private val context: Context) : Cloud.Keys {
    // A copy that was built without a registration at Google has no syncing to offer, and neither has a phone without Google's services.
    override val can by lazy { BuildConfig.SYNC && GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS }
    private var held = ""
    override suspend fun pass(email: String, fresh: Boolean): String? {
        if (fresh && held != "") Identity.getAuthorizationClient(context).clearToken(ClearTokenRequest.builder().setToken(held).build()).done()
        val r = Identity.getAuthorizationClient(context).authorize(request(email)).done()
        return if (r.hasResolution()) null else r.accessToken?.also { held = it }
    }
    companion object {
        private val FOLDER = Scope("https://www.googleapis.com/auth/drive.appdata")
        private fun request(email: String) = AuthorizationRequest.builder().setRequestedScopes(listOf(FOLDER)).apply { if ('@' in email) setAccount(Account(email, "com.google")) }.build()
        /** What Google's services answer; a failure of theirs is a network that did not work, as far as syncing is concerned. */
        private suspend fun <T> Task<T>.done(): T = suspendCancellableCoroutine { c -> addOnSuccessListener { c.resume(it) }.addOnFailureListener { c.resumeWithException(IOException("google services: ${(it as? ApiException)?.statusCode ?: it.message}", it)) }.addOnCanceledListener { c.cancel() } }
        /** Asks for the permission. [ask] shows Google's own window when the person has to say yes there. */
        suspend fun begin(a: Activity, ask: (PendingIntent) -> Unit): String? { val r = Identity.getAuthorizationClient(a).authorize(request("")).done(); val w = r.pendingIntent; if (r.hasResolution() && w != null) { ask(w); return null }; return r.accessToken ?: throw IOException("no permission came") }
        /** What came out of that window. Null when it was closed. */
        fun end(a: Activity, data: Intent?): AuthorizationResult? = try { Identity.getAuthorizationClient(a).getAuthorizationResultFromIntent(data) } catch (e: ApiException) { log(e); null }
        fun granted(r: AuthorizationResult) = r.accessToken?.takeIf { FOLDER.scopeUri in r.grantedScopes }
    }
}
