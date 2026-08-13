import 'dart:ui';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'core/auth/login_preferences.dart';
import 'core/auth/phone_auth_service.dart';
import 'core/error/error_handler.dart';
import 'core/firebase/app_check_bootstrap.dart';
import 'core/firebase/app_check_debug_stub.dart'
    if (dart.library.js_interop) 'core/firebase/app_check_debug_web.dart';
import 'core/firebase/firestore_bootstrap.dart';
import 'core/locality/locality_service.dart';
import 'core/legal/release/legal_release_route_handler.dart';
import 'core/routing/app_routes.dart';
import 'core/routing/auth_route_guard.dart';
import 'core/routing/web_admin_route_listener.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/cleanza_design_tokens.dart';
import 'widgets/design_system/cleanza_dialogs.dart';
import 'firebase_options.dart';
import 'l10n/app_localizations.dart';
import 'screens/app_startup_router.dart';
import 'screens/crm/crm_access_denied_panel.dart';
import 'screens/chat_detail_screen.dart';
import 'screens/job_detail_screen.dart';
import 'screens/payment_pending_screen.dart';
import 'services/push_notification_service.dart';

@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  await PushNotificationService.backgroundMessageHandler(message);
}

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Enable semantics so Phase 03 Playwright E2E can target stable labels/Keys.
  if (kIsWeb) {
    SemanticsBinding.instance.ensureSemantics();
  }
  AppRoutes.captureStartupRoute();

  // Firebase Hosting'in "**/.*" yoksayma kuralı nokta ile başlayan dosyaları
  // deploy'a hiç dahil etmiyor (negation ile geçersiz kılınamadı) — bu yüzden
  // dosya adları nokta içermeyecek şekilde env.dev/env.prod olarak tutuluyor.
  if (kReleaseMode) {
    await dotenv.load(fileName: "env.prod");
  } else {
    await dotenv.load(fileName: "env.dev");
  }

  // App Check debug token must exist before Firebase / App Check JS initializes.
  if (kIsWeb && kDebugMode) {
    enableLocalWebAppCheckDebugToken();
  }

  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  try {
    await configureFirebaseAppCheck();
  } on AppCheckConfigurationException catch (e) {
    if (kReleaseMode) {
      Error.throwWithStackTrace(e, StackTrace.current);
    }
    debugPrint('[AppCheck] configuration skipped in non-release: $e');
  }
  await LocalityService.ensureLoaded();
  print(
    '[main] Firebase initialized projectId=${Firebase.app().options.projectId}',
  );

  if (kIsWeb) {
    if (!(kDebugMode && isLocalWebDebugHost())) {
      try {
        await FirebaseAuth.instance.initializeRecaptchaConfig();
        debugPrint(
          '[main] initializeRecaptchaConfig OK authDomain=${Firebase.app().options.authDomain}',
        );
      } catch (e, st) {
        debugPrint('[main] initializeRecaptchaConfig failed: $e\n$st');
      }
    }
    if (kDebugMode) {
      await PhoneAuthService().configureForDevelopment();
    }
  }

  await FirestoreBootstrap.initialize();
  await LoginPreferences.hasCompletedOnboarding();

  FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);

  FlutterError.onError = (FlutterErrorDetails details) {
    FlutterError.presentError(details);
    GlobalErrorHandler.handleError(details.exception, details.stack);
  };

  PlatformDispatcher.instance.onError = (error, stack) {
    GlobalErrorHandler.handleError(error, stack);
    return true;
  };

  ErrorWidget.builder = (FlutterErrorDetails details) {
    return const CleanzaRenderErrorFallback();
  };

  runApp(const ProviderScope(child: CleanzaApp()));

  Future.microtask(() async {
    try {
      final pushService = PushNotificationService.instance;
      await pushService.initialize();
    } catch (e) {
      debugPrint('Notification init error: $e');
    }
  });
}

class CleanzaApp extends StatefulWidget {
  const CleanzaApp({super.key});

  @override
  State<CleanzaApp> createState() => _CleanzaAppState();
}

class _CleanzaAppState extends State<CleanzaApp> {
  @override
  void initState() {
    super.initState();
    bindWebAdminRouteListener(() {
      AppRouteController.instance.refreshFromBrowser();
    });
    AppRouteController.instance.addListener(_handleRouteRefresh);
  }

  @override
  void dispose() {
    AppRouteController.instance.removeListener(_handleRouteRefresh);
    super.dispose();
  }

  void _handleRouteRefresh() {
    if (mounted) setState(() {});
  }

  Route<dynamic> _authGuardRoute(String routeName) {
    return MaterialPageRoute<void>(
      settings: RouteSettings(name: routeName),
      builder: (context) => AuthGateScreen(requestedRoute: routeName),
    );
  }

  Route<dynamic> _defaultStartupRoute(RouteSettings settings) {
    final normalized = AppRoutes.normalizePath(settings.name);
    return MaterialPageRoute<void>(
      settings: RouteSettings(name: normalized),
      builder: (context) => AppStartupRouter(requestedRoute: normalized),
    );
  }

  Route<dynamic>? _onGenerateRoute(RouteSettings settings) {
    final normalized = AppRoutes.normalizeRouteName(settings.name);
    debugPrint(
      '[AppRoutes] generate route requested=$normalized authUid=${FirebaseAuth.instance.currentUser?.uid ?? 'null'}',
    );

    switch (normalized.split('?').first) {
      case AppRoutes.legalRoute:
      case AppRoutes.legalPlatformTermsRoute:
      case AppRoutes.legalKvkkRoute:
      case AppRoutes.legalPrivacyCookiesRoute:
      case AppRoutes.legalPreInformationRoute:
      case AppRoutes.legalMarketingConsentRoute:
      case AppRoutes.legalCancellationRoute:
        return LegalReleaseRouteHandler.buildRoute(
          RouteSettings(name: normalized, arguments: settings.arguments),
        );
      case '/':
      case AppRoutes.loginRoute:
      case AppRoutes.roleSelectionRoute:
      case AppRoutes.onboardingRoute:
        return _authGuardRoute(normalized);
      case AppRoutes.customerHomeRoute:
      case AppRoutes.providerHomeRoute:
      case AppRoutes.discoveryHomeRoute:
      case AppRoutes.corporateHomeRoute:
      case AppRoutes.teamWorkspaceRoute:
      case AppRoutes.providerInterviewRoute:
      case AppRoutes.messagesRoute:
      case AppRoutes.offersRoute:
      case AppRoutes.notificationsRoute:
      case AppRoutes.profileRoute:
      case AppRoutes.jobsRoute:
      case AppRoutes.addressesRoute:
      case AppRoutes.settingsRoute:
      case AppRoutes.accountSettingsRoute:
      case AppRoutes.jobCreateRoute:
      case AppRoutes.priceResearchRoute:
      case AppRoutes.providerEntryRoute:
      case AppRoutes.accessDeniedRoute:
      case AppRoutes.accountInactiveRoute:
      case AppRoutes.notFoundRoute:
        return _authGuardRoute(normalized);
      case AppRoutes.crmRootRoute:
      case AppRoutes.crmDashboardRoute:
        return _authGuardRoute(AppRoutes.crmDashboardRoute);
      case AppRoutes.crmProviderReviewRoute:
      case AppRoutes.adminProviderReviewRoute:
        return _authGuardRoute(normalized);
      case '/job_detail':
        final jobId = settings.arguments as String;
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => JobDetailScreen(jobId: jobId),
        );
      case '/payment_pending':
        final args = settings.arguments;
        if (args is String) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (context) => PaymentPendingScreen(jobId: args),
          );
        }
        if (args is Map<String, dynamic>) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (context) => PaymentPendingScreen(
              jobId: args['jobId'] as String,
              acceptedOfferId: args['acceptedOfferId'] as String?,
              acceptedProviderId: args['acceptedProviderId'] as String?,
              customerTotal: (args['customerTotal'] as num?)?.toDouble(),
            ),
          );
        }
        return _defaultStartupRoute(settings);
      case '/chat_detail':
        final receiverId = settings.arguments as String;
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => ChatDetailScreen(receiverId: receiverId),
        );
      default:
        if (AppRoutes.isProtectedRoute(normalized)) {
          return _authGuardRoute(normalized);
        }
        return _defaultStartupRoute(settings);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ScreenUtilInit(
      designSize: const Size(375, 812),
      minTextAdapt: true,
      splitScreenMode: true,
      builder: (context, child) {
        return ListenableBuilder(
          listenable: AppRouteController.instance,
          builder: (context, _) {
            return MaterialApp(
              title: 'Cleanza',
              debugShowCheckedModeBanner: false,
              localizationsDelegates: const [
                AppLocalizations.delegate,
                GlobalMaterialLocalizations.delegate,
                GlobalWidgetsLocalizations.delegate,
                GlobalCupertinoLocalizations.delegate,
              ],
              supportedLocales: const [Locale('tr', ''), Locale('en', '')],
              locale: const Locale('tr'),
              theme: AppTheme.lightTheme,
              navigatorKey: PushNotificationService.instance.navigatorKey,
              onGenerateInitialRoutes: (initialRouteName) {
                final normalized = AppRoutes.normalizeRouteName(
                  initialRouteName,
                );
                final route = _onGenerateRoute(RouteSettings(name: normalized));
                return [
                  route ?? _defaultStartupRoute(const RouteSettings(name: '/')),
                ];
              },
              onGenerateRoute: _onGenerateRoute,
              builder: (context, child) {
                return Stack(
                  children: [
                    if (child != null)
                      child
                    else
                      const CrmAuthLoadingScaffold(
                        message: 'Cleanza yükleniyor...',
                      ),
                    if (!kIsWeb)
                      StreamBuilder<List<ConnectivityResult>>(
                        stream: Connectivity().onConnectivityChanged,
                        builder: (context, snapshot) {
                          if (!snapshot.hasData) return const SizedBox.shrink();

                          final results = snapshot.data!;
                          final isOffline = results.contains(
                            ConnectivityResult.none,
                          );

                          if (!isOffline) return const SizedBox.shrink();

                          return Positioned(
                            top: MediaQuery.of(context).padding.top,
                            left: 0,
                            right: 0,
                            child: Material(
                              child: Container(
                                color: CleanzaDesignTokens.error,
                                padding: const EdgeInsets.symmetric(
                                  vertical: 6,
                                ),
                                alignment: Alignment.center,
                                child: const Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(
                                      Icons.wifi_off,
                                      color: Colors.white,
                                      size: 16,
                                    ),
                                    SizedBox(width: 8),
                                    Text(
                                      'İnternet bağlantısı yok',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                      ),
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
              onUnknownRoute: (settings) => _defaultStartupRoute(settings),
            );
          },
        );
      },
    );
  }
}
