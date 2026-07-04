/// Customer favorite provider list helpers (stored on users/{uid}.favoriteProviders).
class ProviderFavoriteHelper {
  ProviderFavoriteHelper._();

  static bool isFavorite(List<String>? favorites, String providerId) {
    return favorites?.contains(providerId) ?? false;
  }

  static List<String> toggle(List<String>? favorites, String providerId) {
    final next = List<String>.from(favorites ?? const []);
    if (next.contains(providerId)) {
      next.remove(providerId);
    } else {
      next.add(providerId);
    }
    return next;
  }
}
