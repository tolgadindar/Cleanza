import 'dart:async';
import 'dart:ui';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:firebase_app_check/firebase_app_check.dart';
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

import 'core/auth/auth_persistence.dart';
import 'core/auth/login_preferences.dart';
import 'core/analytics/install_referrer_service.dart';
import 'core/auth/phone_auth_service.dart';
import 'core/error/error_handler.dart';
import 'core/firebase/app_check_bootstrap.dart';
import 'core/firebase/app_check_debug_stub.dart'
    if (dart.library.js_interop) 'core/firebase/app_check_debug_web.dart';
import 'core/firebase/firestore_bootstrap.dart';
import 'core/locality/locality_service.dart';
import 'core/legal/release/legal_release_route_handler.dart';
import 'services/analytics_service.dart';
import 'widgets/legal/cookie_consent_banner.dart';
import 'core/routing/app_routes.dart';
import 'core/routing/auth_route_guard.dart';
import 'core/routing/web_admin_route_listener.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/cleanza_design_tokens.dart';
import 'core/theme/theme_mode_controller.dart';
import 'widgets/design_system/cleanza_dialogs.dart';
import 'firebase_options.dart';
import 'l10n/app_localizations.dart';
import 'screens/app_startup_router.dart';
import 'screens/crm/crm_access_denied_panel.dart';
import 'screens/crm/crm_access_gate.dart';
import 'screens/crm/crm_provider_360_screen.dart';
import 'models/message_model.dart';
import 'screens/chat_detail_screen.dart';
import 'screens/force_update_screen.dart';
import 'screens/job_detail_screen.dart';
import 'screens/provider_job_detail_screen.dart';
import 'screens/payment_pending_screen.dart';
import 'services/app_version_gate_service.dart';
import 'services/push_notification_service.dart';
import 'services/site_presence_service.dart';
import 'package:url_launcher/url_launcher.dart';
import 'features/cleanza_quotes/cleanza_quote.dart';
import 'features/cleanza_quotes/provider_quotes_screen.dart';
import 'features/fixed_prices/fixed_price_order.dart';
import 'features/fixed_prices/provider_fixed_orders_screen.dart';
import 'features/job_create/phone_request_screen.dart';
import 'features/products/screens/product_catalog_screen.dart';
import 'features/products/screens/customer_product_orders_screen.dart';
import 'features/products/screens/seller_products_screen.dart';
import 'features/products/screens/seller_product_orders_screen.dart';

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

  // Locality picker data (~1MB Turkey city/district/neighborhood JSON) is
  // only needed once a customer reaches an address screen — nothing at
  // startup reads it. It used to be `await`ed here, blocking the first
  // frame on parsing the whole file every single launch. Firing it off
  // unawaited lets it load in the background; by the time any screen
  // actually calls LocalityService.getCities()/etc. (always several user
  // actions into a session), it has almost certainly already finished.
  unawaited(LocalityService.ensureLoaded());

  // Independent of Firebase entirely (SharedPreferences only) — start
  // these now so they run concurrently with the Firebase/App Check/
  // reCAPTCHA network round trips below instead of adding to them
  // sequentially. Awaited just before runApp(), since routing/theme on
  // the first frame depend on their results.
  final localPrefsInit = Future.wait([
    LoginPreferences.hasCompletedOnboarding(),
    ThemeModeController.instance.initialize(),
    // Android first launch after a Play Store ad install: which screen the ad
    // asked for + first-touch UTM. No-op on web and on every later launch.
    InstallReferrerService.initialize(),
  ]);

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
  // Web only — reasserts the user's saved "remember me" persistence mode
  // before the widget tree's first authStateChanges() listener attaches.
  // Previously defined but never called anywhere, so a web session that
  // was ever set to SESSION persistence (remember-me off) had no path back
  // to LOCAL on a later sign-in from a fresh page load.
  await AuthPersistence.configureFromSavedPreference();
  try {
    await configureFirebaseAppCheck();
  } on AppCheckConfigurationException catch (e) {
    if (kReleaseMode) {
      Error.throwWithStackTrace(e, StackTrace.current);
    }
    debugPrint('[AppCheck] configuration skipped in non-release: $e');
  }
  // Warm the App Check attestation token now instead of leaving it to the
  // first admin-enforced callable (enforceAppCheck: true) to request one —
  // Play Integrity/DeviceCheck round trips can take seconds on a slow
  // connection, and that first callable is otherwise the one that races an
  // unready token, surfacing as a confusing "Sunucu yanıtı alınamadı" on the
  // CRM screen. Fire-and-forget: a failure here just leaves the token cold,
  // same as before this change; it must never block or fail startup.
  unawaited(FirebaseAppCheck.instance.getToken().catchError((_) => null));
  debugPrint(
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
  // Was running sequentially after everything above; already running
  // concurrently since the top of main() (see localPrefsInit), so this
  // just waits for whatever's left of it.
  await localPrefsInit;

  // Android-only hard version gate (owner: AppVersionGateService): when
  // Google Play has an update for this phone, or the build is below
  // system_settings/appVersionGate's minBuildNumber, the whole app is
  // replaced by ForceUpdateScreen instead of CleanzaApp — nothing
  // Firebase-auth/routing-related ever builds, so there's nothing to leak
  // through. Web always serves the latest build on reload, so it's never
  // gated. Fails open (treated as up-to-date) whenever it cannot know —
  // must never strand users offline.
  void showForceUpdate(AppVersionGateResult gate) {
    runApp(
      ForceUpdateScreen(
        message: gate.message!,
        playStoreUrl: gate.playStoreUrl!,
        playClient: AppVersionGateService.playClient,
        release: gate.release,
      ),
    );
  }

  AppVersionGateResult? versionGate;
  if (!kIsWeb) {
    AppVersionGateService.useDevicePlay();
    versionGate = await AppVersionGateService.check();
    if (versionGate.status == AppVersionGateStatus.forceUpdate) {
      showForceUpdate(versionGate);
      return;
    }
    // Asked again when the app comes back after a long break.
    AppVersionGateService.watchResume(onForceUpdate: showForceUpdate);
  }
  // Anonymous "kaç kişi şu an sitede" heartbeat — fire-and-forget, must
  // never block or fail startup. See site_presence_service.dart.
  SitePresenceService.instance.start();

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

  if (versionGate != null &&
      versionGate.status == AppVersionGateStatus.softUpdate) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = PushNotificationService.instance.navigatorKey.currentContext;
      if (ctx == null) return;
      final messenger = ScaffoldMessenger.of(ctx);
      messenger.showMaterialBanner(
        MaterialBanner(
          content: Text(
            versionGate!.message ?? 'Yeni bir Cleanza güncellemesi mevcut.',
          ),
          actions: [
            TextButton(
              onPressed: () {
                messenger.hideCurrentMaterialBanner();
                launchUrl(
                  Uri.parse(versionGate!.playStoreUrl!),
                  mode: LaunchMode.externalApplication,
                );
              },
              child: const Text('Güncelle'),
            ),
            TextButton(
              onPressed: messenger.hideCurrentMaterialBanner,
              child: const Text('Kapat'),
            ),
          ],
        ),
      );
    });
  }

  Future.microtask(() async {
    try {
      final pushService = PushNotificationService.instance;
      await pushService.initialize();
      // FCM token is only requested/saved once we know who's signed in —
      // without this, fcmToken never gets written to users/{uid} and every
      // push path (campaigns, job alerts, admin alerts) silently has no
      // device to deliver to (found 2026-10-01: initializeForUser had no
      // call site anywhere in the app).
      FirebaseAuth.instance.authStateChanges().listen((user) {
        if (user != null) {
          unawaited(pushService.initializeForUser(user.uid));
        }
      });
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
    // Day/night switches need a full remount (see the MaterialApp key
    // below), not just a setState — a plain rebuild wouldn't re-run every
    // already-mounted screen's build() to pick up the new AppTheme colors.
    ThemeModeController.instance.addListener(_handleRouteRefresh);
    // Kayıtlı çerez izni varsa Firebase Analytics + Meta Pixel'i açılışta
    // başlat (aksi halde Pixel ancak bir sonraki analitik olayda yüklenirdi).
    unawaited(AnalyticsService.instance.syncConsent());
  }

  @override
  void dispose() {
    AppRouteController.instance.removeListener(_handleRouteRefresh);
    ThemeModeController.instance.removeListener(_handleRouteRefresh);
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
      case AppRoutes.guestJobStartRoute:
      case AppRoutes.corporateEntryRoute:
        return _authGuardRoute(normalized);
      case AppRoutes.phoneRequestRoute:
        return MaterialPageRoute<void>(
          settings: RouteSettings(name: normalized),
          builder: (context) => const PhoneRequestScreen(),
        );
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
      case AppRoutes.crmProviderRoute:
        final crmProviderId = settings.arguments;
        if (crmProviderId is! String || crmProviderId.isEmpty) {
          return _authGuardRoute(AppRoutes.crmDashboardRoute);
        }
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => CrmAccessGate(
            builder: (context, staff) => CrmProvider360Screen(
              staff: staff,
              providerId: crmProviderId,
            ),
          ),
        );
      // Ürün + montaj pazaryeri (Faz A: İzmir, avize).
      case '/products':
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const ProductCatalogScreen(),
        );
      case '/my_product_orders':
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const MyProductOrdersScreen(),
        );
      case '/provider_products':
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const SellerProductsScreen(),
        );
      case '/provider_product_orders':
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const SellerProductOrdersScreen(),
        );
      case ProviderFixedOrders.route:
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const ProviderFixedOrdersScreen(),
        );
      case CleanzaQuote.providerRoute:
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => const ProviderQuotesScreen(),
        );
      case '/job_detail':
        final jobId = settings.arguments as String;
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => JobDetailScreen(jobId: jobId),
        );
      case '/provider_job_detail':
        // The server sends this route with the usta's job notifications
        // ("Teklifiniz kabul edildi", "Müşteri ödemeyi yaptı"); it had no case
        // here, so a tap went back to the home screen.
        final providerJobId = settings.arguments;
        if (providerJobId is String && providerJobId.isNotEmpty) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (context) => ProviderJobDetailScreen(jobId: providerJobId),
          );
        }
        return _defaultStartupRoute(settings);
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
        if (settings.arguments is! String) return _defaultStartupRoute(settings);
        final receiverId = MessageModel.otherUserOf(
          settings.arguments as String,
          FirebaseAuth.instance.currentUser?.uid,
        );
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
              // Changes only when day/night mode actually flips — forces
              // Flutter to fully remount the Navigator/every screen so none
              // of them keep rendering stale AppTheme colors after a
              // switch. A plain route-refresh rebuild keeps the same key,
              // so normal navigation state is unaffected.
              key: ValueKey(AppThemeMode.brightness.value),
              title: 'Cleanza Company',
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
                    const Positioned(
                      left: 0,
                      right: 0,
                      bottom: 0,
                      child: CookieConsentBanner(),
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
