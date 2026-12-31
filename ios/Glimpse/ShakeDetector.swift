import Foundation
import CoreMotion

/// Gravity-filtered 2-peak CoreMotion accelerometer shake detector.
/// Exact port of Android's ShakeDetector.kt (converted from iOS g units to m/s^2)
/// so wrist shakes feel responsive and energetic while firm screen taps are ignored.
final class ShakeDetector {

    private let motionManager = CMMotionManager()
    private let queue: OperationQueue = {
        let q = OperationQueue()
        q.name = "com.glimpse.shakedetector"
        q.qualityOfService = .userInteractive
        q.maxConcurrentOperationCount = 1
        return q
    }()

    private let onShake: (Float) -> Void

    private var gravityX: Double = 0
    private var gravityY: Double = 0
    private var gravityZ: Double = 0
    private var initialized = false
    private var startedAtMs: Double = 0
    private var lastShakeAtMs: Double = 0
    private var firstPeakAtMs: Double = 0
    private var firstPeakAccel: Double = 0

    private static let gravityMS2: Double = 9.80665
    private static let alpha: Double = 0.80
    private static let warmupMs: Double = 350.0
    private static let cooldownMs: Double = 850.0
    private static let minPeakGapMs: Double = 90.0
    private static let maxShakeWindowMs: Double = 520.0
    private static let shakeThresholdMS2: Double = 13.2

    init(onShake: @escaping (Float) -> Void) {
        self.onShake = onShake
    }

    deinit {
        stop()
    }

    func start() {
        guard motionManager.isAccelerometerAvailable, !motionManager.isAccelerometerActive else {
            return
        }

        queue.addOperation { [weak self] in
            guard let self = self else { return }
            self.initialized = false
            self.firstPeakAtMs = 0
            self.firstPeakAccel = 0
            self.startedAtMs = ProcessInfo.processInfo.systemUptime * 1000.0
        }

        motionManager.accelerometerUpdateInterval = 1.0 / 30.0
        motionManager.startAccelerometerUpdates(to: queue) { [weak self] data, _ in
            guard let self = self, let accel = data?.acceleration else { return }
            self.processSample(
                x: accel.x * Self.gravityMS2,
                y: accel.y * Self.gravityMS2,
                z: accel.z * Self.gravityMS2
            )
        }
    }

    func stop() {
        if motionManager.isAccelerometerActive {
            motionManager.stopAccelerometerUpdates()
        }
    }

    private func processSample(x: Double, y: Double, z: Double) {
        if !initialized {
            gravityX = x
            gravityY = y
            gravityZ = z
            initialized = true
            return
        }

        gravityX = Self.alpha * gravityX + (1.0 - Self.alpha) * x
        gravityY = Self.alpha * gravityY + (1.0 - Self.alpha) * y
        gravityZ = Self.alpha * gravityZ + (1.0 - Self.alpha) * z

        let lx = x - gravityX
        let ly = y - gravityY
        let lz = z - gravityZ
        let linearAccel = sqrt(lx * lx + ly * ly + lz * lz)

        let now = ProcessInfo.processInfo.systemUptime * 1000.0
        if now - startedAtMs < Self.warmupMs { return }
        if now - lastShakeAtMs < Self.cooldownMs { return }

        if firstPeakAtMs > 0 && now - firstPeakAtMs > Self.maxShakeWindowMs {
            firstPeakAtMs = 0
            firstPeakAccel = 0
        }

        if linearAccel < Self.shakeThresholdMS2 { return }

        if firstPeakAtMs == 0 {
            firstPeakAtMs = now
            firstPeakAccel = linearAccel
            return
        }

        if now - firstPeakAtMs < Self.minPeakGapMs {
            if linearAccel > firstPeakAccel {
                firstPeakAccel = linearAccel
            }
            return
        }

        let peak = max(firstPeakAccel, linearAccel)
        firstPeakAtMs = 0
        firstPeakAccel = 0
        lastShakeAtMs = now

        let rawStrength = (peak - Self.shakeThresholdMS2) / 7.5 + 1.55
        let clamped = Float(min(2.55, max(1.55, rawStrength)))
        DispatchQueue.main.async { [weak self] in
            self?.onShake(clamped)
        }
    }
}
