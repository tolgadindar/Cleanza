package com.birtakimyazilim.cleanza

import android.content.Context
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.InstallStatus
import io.flutter.plugin.common.EventChannel

/**
 * How far Google Play's own download of a Cleanza update is. The
 * in_app_update plugin starts and installs the update but reports no bytes.
 * Read only: nothing is downloaded here.
 *
 * Dart side: PlayUpdateClient.progress (app_version_gate_service.dart).
 */
class PlayUpdateProgress(private val context: Context) : EventChannel.StreamHandler {
    companion object {
        const val CHANNEL = "cleanza/play_update_progress"

        private val UNDER_WAY = setOf(
            InstallStatus.PENDING,
            InstallStatus.DOWNLOADING,
            InstallStatus.DOWNLOADED,
            InstallStatus.INSTALLING,
        )
    }

    private var manager: AppUpdateManager? = null
    private var listener: InstallStateUpdatedListener? = null

    override fun onListen(arguments: Any?, events: EventChannel.EventSink) {
        stop()
        val updates = AppUpdateManagerFactory.create(context)
        val onState = InstallStateUpdatedListener { state ->
            events.success(
                report(state.installStatus(), state.bytesDownloaded(), state.totalBytesToDownload())
            )
        }
        manager = updates
        listener = onState
        updates.registerListener(onState)
        // Where a download that is already under way stands now; an old failure
        // is not news.
        updates.appUpdateInfo.addOnSuccessListener { info ->
            if (listener === onState && info.installStatus() in UNDER_WAY) {
                events.success(
                    report(info.installStatus(), info.bytesDownloaded(), info.totalBytesToDownload())
                )
            }
        }
    }

    override fun onCancel(arguments: Any?) = stop()

    private fun stop() {
        listener?.let { manager?.unregisterListener(it) }
        listener = null
        manager = null
    }

    private fun report(status: Int, downloaded: Long, total: Long): Map<String, Any> =
        mapOf("status" to status, "downloaded" to downloaded, "total" to total)
}
