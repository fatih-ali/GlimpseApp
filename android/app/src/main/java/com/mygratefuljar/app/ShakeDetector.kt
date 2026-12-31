package com.mygratefuljar.app

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlin.math.sqrt

/**
 * Gravity-filtered 2-peak accelerometer shake detector.
 * Requiring two distinct peaks prevents firm screen taps from falsely triggering
 * a random-card shake while keeping real wrist shakes responsive and energetic.
 */
class ShakeDetector(
    context: Context,
    private val onShake: (strength: Float) -> Unit
) : SensorEventListener {

    private val sensorManager =
        context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    private val accelerometer =
        sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

    private var gravityX = 0f
    private var gravityY = 0f
    private var gravityZ = 0f
    private var initialized = false
    private var startedAtMs = 0L
    private var lastShakeAtMs = 0L
    private var firstPeakAtMs = 0L
    private var firstPeakAccel = 0f

    fun start() {
        val sensor = accelerometer ?: return
        initialized = false
        firstPeakAtMs = 0L
        firstPeakAccel = 0f
        startedAtMs = System.currentTimeMillis()
        sensorManager?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
    }

    fun stop() {
        sensorManager?.unregisterListener(this)
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor.type != Sensor.TYPE_ACCELEROMETER) return
        val x = event.values[0]
        val y = event.values[1]
        val z = event.values[2]

        if (!initialized) {
            gravityX = x
            gravityY = y
            gravityZ = z
            initialized = true
            return
        }

        val alpha = 0.80f
        gravityX = alpha * gravityX + (1f - alpha) * x
        gravityY = alpha * gravityY + (1f - alpha) * y
        gravityZ = alpha * gravityZ + (1f - alpha) * z

        val lx = x - gravityX
        val ly = y - gravityY
        val lz = z - gravityZ
        val linearAccel = sqrt(lx * lx + ly * ly + lz * lz)

        val now = System.currentTimeMillis()
        if (now - startedAtMs < WARMUP_MS) return
        if (now - lastShakeAtMs < COOLDOWN_MS) return

        if (firstPeakAtMs > 0L && now - firstPeakAtMs > MAX_SHAKE_WINDOW_MS) {
            firstPeakAtMs = 0L
            firstPeakAccel = 0f
        }

        if (linearAccel < SHAKE_THRESHOLD_MS2) return

        if (firstPeakAtMs == 0L) {
            firstPeakAtMs = now
            firstPeakAccel = linearAccel
            return
        }

        if (now - firstPeakAtMs < MIN_PEAK_GAP_MS) {
            if (linearAccel > firstPeakAccel) firstPeakAccel = linearAccel
            return
        }

        val peak = maxOf(firstPeakAccel, linearAccel)
        firstPeakAtMs = 0L
        firstPeakAccel = 0f
        lastShakeAtMs = now
        val strength = ((peak - SHAKE_THRESHOLD_MS2) / 7.5f + 1.55f).coerceIn(1.55f, 2.55f)
        onShake(strength)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private companion object {
        const val WARMUP_MS = 350L
        const val COOLDOWN_MS = 850L
        const val MIN_PEAK_GAP_MS = 90L
        const val MAX_SHAKE_WINDOW_MS = 520L
        const val SHAKE_THRESHOLD_MS2 = 13.2f
    }
}
