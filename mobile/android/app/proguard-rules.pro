# Flutter's own wrapper classes.
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.**  { *; }
-keep class io.flutter.util.**  { *; }
-keep class io.flutter.view.**  { *; }
-keep class io.flutter.**  { *; }
-keep class io.flutter.plugins.**  { *; }

# Dio/OkHttp + Gson-style reflection used by several plugins.
-keepattributes Signature
-keepattributes *Annotation*
-dontwarn okhttp3.**
-dontwarn okio.**

# local_auth / BiometricPrompt reflection.
-keep class androidx.biometric.** { *; }

# Flutter's optional deferred-components support refers to Play Core, which
# this app neither uses nor ships.
-dontwarn com.google.android.play.core.**
