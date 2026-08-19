# Google Sign-In / Play Services Auth / Credential Manager
-keep class com.google.android.gms.auth.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.signin.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class androidx.credentials.** { *; }

# Play Integrity (App Check)
-keep class com.google.android.play.core.integrity.** { *; }

# Firebase Auth / Firestore / gRPC / Protobuf (reflection-based serialization)
-keep class com.google.firebase.** { *; }
-keep class com.google.firestore.v1.** { *; }
-keep class com.google.protobuf.** { *; }
-keep class io.grpc.** { *; }
-keepattributes Signature, *Annotation*, InnerClasses, EnclosingMethod

# Flutter Play Store split-install stub (referenced by the engine even when unused)
-keep class io.flutter.embedding.engine.deferredcomponents.** { *; }
-keep class com.google.android.play.core.splitcompat.** { *; }
-keep class com.google.android.play.core.splitinstall.** { *; }
-keep class com.google.android.play.core.tasks.** { *; }

-dontwarn com.google.android.play.core.**

# grpc-okhttp optionally references the legacy OkHttp v2 API (com.squareup.okhttp.*)
# via reflection as a fallback path; it is never present/loaded on Android and is
# not on the classpath, so R8 cannot resolve it — safe to silence.
-dontwarn com.squareup.okhttp.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
