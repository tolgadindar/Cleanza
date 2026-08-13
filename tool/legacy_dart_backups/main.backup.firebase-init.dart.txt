import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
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
import 'utils/firestore_init.dart'; // Firestore başlangıç verileri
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
  await Firebase.initializeApp();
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
    
    // Firebase initialization
  try {
    await Firebase.initializeApp();
    
    // Firestore offline persistence aktif et
    FirebaseFirestore.instance.settings = const Settings(
      persistenceEnabled: true,
      cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
    );
    
    // FCM background message handler
    FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);
    
  } catch (e, stack) {
    debugPrint('Firebase initialization error: $e');
    GlobalErrorHandler.handleError(e, stack);
    // Not: Firebase projesi henüz kurulmadıysa burada hata alabilirsiniz
    // Firebase Console'dan projenizi oluşturup google-services.json ve GoogleService-Info.plist dosyalarını eklemelisiniz
  }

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

    try {
      final initializer = FirestoreInitializer();
      await initializer.initializeCategories();
    } catch (e) {
      debugPrint('Kategori oluşturma hatası (normal olabilir): $e');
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
          },

          builder: (context, child) {
            return Stack(
              children: [
                if (child != null) child,
                // Offline Banner
                StreamBuilder<List<ConnectivityResult>>(
                  stream: Connectivity().onConnectivityChanged,
                  builder: (context, snapshot) {
                    final results = snapshot.data ?? [];
                    final isOffline = results.isEmpty || results.contains(ConnectivityResult.none);
                    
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
