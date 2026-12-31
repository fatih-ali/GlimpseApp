# Keep JavascriptInterface bridge methods intact if minification is enabled later.
-keepclassmembers class com.mygratefuljar.app.MainActivity$JarBridge {
    @android.webkit.JavascriptInterface <methods>;
}
