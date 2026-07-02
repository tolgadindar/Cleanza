import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'firebase_options.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'core/theme/app_theme.dart';

// AKIŞ İÇİN GEREKLİ IMPORTLAR
import 'screens/auth_wrapper.dart'; // Auth durumuna göre yönlendirme
import 'screens/job_detail_screen.dart'; // Job Detail
import 'screens/chat_detail_screen.dart'; // Chat Detail
import 'screens/admin_provider_review_screen.dart'; // Dev admin review
import 'services/notification_service.dart'; // Push notifications
import 'l10n/app_localizations.dart'; // Localization
import 'core/error/error_handler.dart'; // Error Handler
import 'package:flutter_dotenv/flutter_dotenv.dart'; // Dotenv
import 'package:connectivity_plus/connectivity_plus.dart'; // Connectivity
import 'package:flutter/foundation.dart'; // kReleaseMode
import 'dart:ui';

// Background message handler (top-level function)
@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );
  await NotificationService.backgroundMessageHandler(message);
}

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Environment variables
  if (kReleaseMode) {
    await dotenv.load(fileName: ".env.prod");
  } else {
    await dotenv.load(fileName: ".env.dev");
  }

  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );

  // Firestore offline persistence aktif et
  FirebaseFirestore.instance.settings = const Settings(
    persistenceEnabled: true,
    cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
  );

  // FCM background message handler
  FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);

  // Flutter global error handler
  FlutterError.onError = (FlutterErrorDetails details) {
    FlutterError.presentError(details);
    GlobalErrorHandler.handleError(details.exception, details.stack);
  };

  // Asynchronous error handler
  PlatformDispatcher.instance.onError = (error, stack) {
    GlobalErrorHandler.handleError(error, stack);
    return true;
  };
  
  runApp(
    const ProviderScope(
      child: CleanzaApp(),
    ),
  );

  // Ağır başlangıç işlemlerini UI sonrası çalıştır (açılışı hızlandırır)
  Future.microtask(() async {
    try {
      final notificationService = NotificationService.instance;
      await notificationService.initialize();
    } catch (e) {
      debugPrint('Notification init error: $e');
    }
  });
}

class CleanzaApp extends StatelessWidget {
  const CleanzaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ScreenUtilInit(
      designSize: const Size(375, 812), // iPhone X design size
      minTextAdapt: true,
      splitScreenMode: true,
      builder: (context, child) {
        return MaterialApp(
          title: 'Cleanza',
          debugShowCheckedModeBanner: false,
          
          // Localization
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          supportedLocales: const [
            Locale('tr', ''),
            Locale('en', ''),
          ],
          locale: const Locale('tr'), // Varsayılan dil Türkçe
          
          // Dark Olive kurumsal tema
          theme: AppTheme.lightTheme,
          
          navigatorKey: NotificationService.instance.navigatorKey,
          routes: {
            '/job_detail': (context) {
              final jobId = ModalRoute.of(context)!.settings.arguments as String;
              return JobDetailScreen(jobId: jobId);
            },
            '/chat_detail': (context) {
              final receiverId = ModalRoute.of(context)!.settings.arguments as String;
              return ChatDetailScreen(receiverId: receiverId);
            },
            if (!kReleaseMode)
              '/dev/admin/provider-review': (context) => const AdminProviderReviewScreen(),
          },

          builder: (context, child) {
            return Stack(
              children: [
                if (child != null) child,
                // Offline Banner (mobile only; connectivity_plus is unreliable on web)
                if (!kIsWeb)
                  StreamBuilder<List<ConnectivityResult>>(
                    stream: Connectivity().onConnectivityChanged,
                    builder: (context, snapshot) {
                      if (!snapshot.hasData) return const SizedBox.shrink();

                      final results = snapshot.data!;
                      final isOffline = results.contains(ConnectivityResult.none);

                      if (!isOffline) return const SizedBox.shrink();

                    return Positioned(
                      top: MediaQuery.of(context).padding.top,
                      left: 0,
                      right: 0,
                      child: Material(
                        child: Container(
                          color: Colors.red.shade700,
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          alignment: Alignment.center,
                          child: const Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.wifi_off, color: Colors.white, size: 16),
                              SizedBox(width: 8),
                              Text(
                                "İnternet bağlantısı yok",
                                style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ],
            );
          },

          // Auth durumuna göre kullanıcıyı yönlendir
          // Eğer giriş yapmışsa ana sayfaya, yapmamışsa onboarding'e gider
          home: const AuthWrapper(),
        );
      },
    );
  }
}
