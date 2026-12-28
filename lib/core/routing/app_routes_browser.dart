export 'app_routes_platform.dart'
    if (dart.library.html) 'app_routes_platform_web.dart';

import 'app_routes_platform.dart'
    if (dart.library.html) 'app_routes_platform_web.dart'
    as platform;

String? readBrowserQueryParam(String key) =>
    platform.readBrowserQueryParamImpl(key);

/// Açılış adresindeki derin bağlantı parametresini bir kez verir (web).
String? takeStartupQueryParam(String key) =>
    platform.takeStartupQueryParamImpl(key);

/// Aynı parametreyi silmeden okur.
String? peekStartupQueryParam(String key) =>
    platform.peekStartupQueryParamImpl(key);
