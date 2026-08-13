/// Non-web: App Check debug token hook is a no-op.
bool isLocalWebDebugHost() => false;

/// Returns false on non-web platforms.
bool enableLocalWebAppCheckDebugToken() => false;

Future<bool> prepareLocalWebAppCheckDebugToken() async => false;

const localhostAppCheckProviderPlaceholderKey = '';

String localhostAppCheckWebProviderKey({required bool hasRecaptchaSiteKey}) =>
    '';
