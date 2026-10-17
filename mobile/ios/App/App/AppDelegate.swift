import UIKit
import Capacitor

/**
 SahaFit on iOS: a Capacitor shell around saha-fit.com (capacitor.config.ts). The window and the web view are made by
 SceneDelegate; the addresses that open the app (end of the Google sign-in in Safari) go through it to the App plugin.
 See docs/app-ios.md.
 */
@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
