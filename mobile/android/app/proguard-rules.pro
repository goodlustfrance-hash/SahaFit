# R8 rules of the SahaFit app (release build, see app/build.gradle).
#
# Already covered by the libraries' own rules, merged by the build:
# - Capacitor (capacitor-android): every plugin class and its @PluginMethod, @PermissionCallback and
#   @ActivityCallback methods, called by name from the bridge;
# - @capgo/capacitor-social-login: its classes, Capacitor, OkHttp, Google sign-in and Credential Manager;
# - Firebase Messaging and WorkManager (the geolocation plugin's geofence worker).
# RevenueCat is not in the Android app (capacitor.config.ts, android.includePlugins): it pays with Stripe.
# Services, receivers and activities declared in the manifests (the GPS foreground service among them) are kept by
# the build. Methods annotated @JavascriptInterface are kept by proguard-android-optimize.txt.

# Crash stack traces keep their line numbers (decoded with mapping.txt, in the android-release run's artifact)
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Plugins built without their own rules: the classes the bridge or Android reach by name
-keep class com.capgo.capacitor_background_geolocation.** { *; }
-keep class com.capacitorjs.plugins.app.** { *; }
-keep class com.capacitorjs.plugins.browser.** { *; }
-keep class com.capacitorjs.plugins.pushnotifications.** { *; }
-keep class com.getcapacitor.community.tts.** { *; }
-keep class app.capgo.pedometer.** { *; }
