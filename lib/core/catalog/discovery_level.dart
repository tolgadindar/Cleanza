/// Master-spec discovery levels (K0–K3). Distinct from pricing [DiscoveryTier].
enum DiscoveryLevel {
  /// No discovery — direct service path.
  k0,

  /// Remote pre-discovery (media / answers).
  k1,

  /// On-site discovery.
  k2,

  /// Regulated / authorized workflow.
  k3,
}

extension DiscoveryLevelX on DiscoveryLevel {
  String get key {
    switch (this) {
      case DiscoveryLevel.k0:
        return 'k0';
      case DiscoveryLevel.k1:
        return 'k1';
      case DiscoveryLevel.k2:
        return 'k2';
      case DiscoveryLevel.k3:
        return 'k3';
    }
  }

  String get labelTr {
    switch (this) {
      case DiscoveryLevel.k0:
        return 'Keşif yok (doğrudan hizmet)';
      case DiscoveryLevel.k1:
        return 'Uzaktan ön keşif';
      case DiscoveryLevel.k2:
        return 'Yerinde keşif';
      case DiscoveryLevel.k3:
        return 'Regüle / yetkili iş akışı';
    }
  }

  int get rank {
    switch (this) {
      case DiscoveryLevel.k0:
        return 0;
      case DiscoveryLevel.k1:
        return 1;
      case DiscoveryLevel.k2:
        return 2;
      case DiscoveryLevel.k3:
        return 3;
    }
  }

  static DiscoveryLevel fromKey(String? raw) {
    switch ((raw ?? '').trim().toLowerCase()) {
      case 'k1':
      case '1':
      case 'remote':
        return DiscoveryLevel.k1;
      case 'k2':
      case '2':
      case 'onsite':
        return DiscoveryLevel.k2;
      case 'k3':
      case '3':
      case 'regulated':
        return DiscoveryLevel.k3;
      case 'k0':
      case '0':
      case 'none':
      default:
        return DiscoveryLevel.k0;
    }
  }

  DiscoveryLevel maxWith(DiscoveryLevel other) =>
      rank >= other.rank ? this : other;
}
