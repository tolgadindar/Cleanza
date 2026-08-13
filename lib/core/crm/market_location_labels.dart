/// Turkish labels for market location administration.
class MarketLocationLabels {
  MarketLocationLabels._();

  static const marketState = <String, String>{
    'closed': 'Kapalı',
    'provider_only': 'Usta Alımı',
    'customer_pilot': 'Kontrollü Pilot',
    'fully_open': 'Tam Aktif',
  };

  static String marketStateFor(String? code) =>
      marketState[code] ?? 'Bilinmeyen durum';
}
