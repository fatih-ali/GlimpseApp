package com.mygratefuljar.app

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

/**
 * Pure-Android weekly gentle reminder scheduler (no WorkManager/Firebase bloat).
 * Reschedules cleanly after each trigger and across device reboots.
 */
object ReminderScheduler {
    const val CHANNEL_ID = "glimpse_weekly_reminder"
    const val NOTIFICATION_ID = 2027
    const val ACTION_REMINDER = "com.mygratefuljar.app.ACTION_WEEKLY_REMINDER"
    private const val PREFS_NAME = "glimpse_settings"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Weekly memory reminder",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "One gentle nudge each week to tuck a good memory into Glimpse."
            enableVibration(true)
        }
        nm.createNotificationChannel(channel)
    }

    /**
     * @param jsDayOfWeek 0=Sunday .. 6=Saturday (matching JS Date.getDay())
     */
    fun schedule(context: Context, enabled: Boolean, jsDayOfWeek: Int, hour: Int, minute: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val safeDay = jsDayOfWeek.coerceIn(0, 6)
        val safeHour = hour.coerceIn(0, 23)
        val safeMin = minute.coerceIn(0, 59)
        prefs.edit()
            .putBoolean("reminderEnabled", enabled)
            .putInt("reminderDay", safeDay)
            .putInt("reminderHour", safeHour)
            .putInt("reminderMinute", safeMin)
            .apply()

        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val pi = reminderPendingIntent(context)
        am.cancel(pi)
        if (!enabled) return

        ensureChannel(context)
        val calDay = safeDay + 1 // Calendar.SUNDAY == 1 .. Calendar.SATURDAY == 7
        val next = Calendar.getInstance().apply {
            set(Calendar.DAY_OF_WEEK, calDay)
            set(Calendar.HOUR_OF_DAY, safeHour)
            set(Calendar.MINUTE, safeMin)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis() + 30_000L) {
                add(Calendar.DAY_OF_YEAR, 7)
            }
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.timeInMillis, pi)
            } else {
                am.set(AlarmManager.RTC_WAKEUP, next.timeInMillis, pi)
            }
        } catch (_: SecurityException) {
            am.set(AlarmManager.RTC_WAKEUP, next.timeInMillis, pi)
        }
    }

    fun rescheduleFromPrefs(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean("reminderEnabled", false)) return
        schedule(
            context,
            true,
            prefs.getInt("reminderDay", 0),
            prefs.getInt("reminderHour", 20),
            prefs.getInt("reminderMinute", 0)
        )
    }

    private fun reminderPendingIntent(context: Context): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            action = ACTION_REMINDER
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        return PendingIntent.getBroadcast(context, NOTIFICATION_ID, intent, flags)
    }
}
