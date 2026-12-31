import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?
    private weak var rootViewController: ViewController?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        window.backgroundColor = ViewController.sageBackgroundColor

        let vc = ViewController()
        self.rootViewController = vc
        window.rootViewController = vc
        window.makeKeyAndVisible()
        self.window = window
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        rootViewController?.handleAppResumed()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        rootViewController?.handleAppPaused()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        rootViewController?.handleAppPaused()
    }
}
