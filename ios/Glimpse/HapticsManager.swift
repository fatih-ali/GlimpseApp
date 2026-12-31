import UIKit

/// Pre-warmed Taptic Engine manager matching Android's haptic vocabulary
/// (light, medium, shake, throttled tick) with zero first-tap latency.
final class HapticsManager {

    private let lightGenerator = UIImpactFeedbackGenerator(style: .light)
    private let mediumGenerator = UIImpactFeedbackGenerator(style: .medium)
    private let heavyGenerator = UIImpactFeedbackGenerator(style: .heavy)
    private let selectionGenerator = UISelectionFeedbackGenerator()

    private var lastTickUptimeMs: Double = 0
    private let tickMinGapMs: Double = 150.0

    func prepareAll() {
        lightGenerator.prepare()
        mediumGenerator.prepare()
        heavyGenerator.prepare()
        selectionGenerator.prepare()
    }

    func light() {
        lightGenerator.impactOccurred(intensity: 0.72)
        lightGenerator.prepare()
    }

    func medium() {
        mediumGenerator.impactOccurred(intensity: 0.90)
        mediumGenerator.prepare()
    }

    func shake() {
        heavyGenerator.impactOccurred(intensity: 1.0)
        heavyGenerator.prepare()
    }

    func tick() {
        let nowMs = ProcessInfo.processInfo.systemUptime * 1000.0
        if nowMs - lastTickUptimeMs < tickMinGapMs { return }
        lastTickUptimeMs = nowMs
        selectionGenerator.selectionChanged()
        selectionGenerator.prepare()
    }
}
