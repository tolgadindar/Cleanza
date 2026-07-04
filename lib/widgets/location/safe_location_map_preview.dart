import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/app_theme.dart';

/// Web-safe location preview. Avoids Google Maps JS crash when API is unavailable.
class SafeLocationMapPreview extends StatelessWidget {
  const SafeLocationMapPreview({
    super.key,
    required this.latitude,
    required this.longitude,
    this.height = 180,
    this.locationLabel,
    this.onRetry,
  });

  final double latitude;
  final double longitude;
  final double height;
  final String? locationLabel;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return _StaticLocationPreview(
        latitude: latitude,
        longitude: longitude,
        height: height,
        locationLabel: locationLabel,
        onRetry: onRetry,
      );
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: SizedBox(
        height: height,
        child: GoogleMap(
          initialCameraPosition: CameraPosition(
            target: LatLng(latitude, longitude),
            zoom: 15,
          ),
          markers: {
            Marker(
              markerId: const MarkerId('selected'),
              position: LatLng(latitude, longitude),
              infoWindow: const InfoWindow(title: 'Konumunuz'),
            ),
          },
          myLocationEnabled: false,
          zoomControlsEnabled: false,
          compassEnabled: false,
          liteModeEnabled: true,
          onMapCreated: (_) {},
        ),
      ),
    );
  }
}

class SafeLocationMapPlaceholder extends StatelessWidget {
  const SafeLocationMapPlaceholder({
    super.key,
    required this.height,
    this.message = 'Konum alınamadı',
    this.onRetry,
    this.onOpenSettings,
  });

  final double height;
  final String message;
  final VoidCallback? onRetry;
  final VoidCallback? onOpenSettings;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
      ),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.location_off_outlined, color: AppTheme.textCream.withValues(alpha: 0.55), size: 36),
              const SizedBox(height: 8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75)),
              ),
              if (onRetry != null) ...[
                const SizedBox(height: 8),
                TextButton(
                  onPressed: onRetry,
                  child: const Text('Tekrar Dene', style: TextStyle(color: AppTheme.accentMustard)),
                ),
              ],
              if (onOpenSettings != null)
                TextButton(
                  onPressed: onOpenSettings,
                  child: const Text('Ayarları Aç', style: TextStyle(color: AppTheme.accentMustard)),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StaticLocationPreview extends StatelessWidget {
  const _StaticLocationPreview({
    required this.latitude,
    required this.longitude,
    required this.height,
    this.locationLabel,
    this.onRetry,
  });

  final double latitude;
  final double longitude;
  final double height;
  final String? locationLabel;
  final VoidCallback? onRetry;

  Future<void> _openExternalMap() async {
    final uri = Uri.parse('https://www.google.com/maps/search/?api=1&query=$latitude,$longitude');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
        gradient: LinearGradient(
          colors: [
            AppTheme.surfaceOlive,
            AppTheme.primaryOlive.withValues(alpha: 0.85),
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Stack(
        children: [
          Positioned.fill(
            child: CustomPaint(
              painter: _MapGridPainter(),
            ),
          ),
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.location_on, color: AppTheme.accentMustard, size: 42),
                const SizedBox(height: 8),
                Text(
                  locationLabel ?? 'Konumunuz seçildi',
                  style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 4),
                Text(
                  '${latitude.toStringAsFixed(5)}, ${longitude.toStringAsFixed(5)}',
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.65), fontSize: 12),
                ),
              ],
            ),
          ),
          Positioned(
            left: 12,
            right: 12,
            bottom: 12,
            child: Row(
              children: [
                if (onRetry != null)
                  TextButton(
                    onPressed: onRetry,
                    child: const Text('Yenile', style: TextStyle(color: AppTheme.accentMustard)),
                  ),
                const Spacer(),
                TextButton.icon(
                  onPressed: _openExternalMap,
                  icon: const Icon(Icons.map_outlined, color: AppTheme.accentMustard, size: 18),
                  label: const Text('Haritada Aç', style: TextStyle(color: AppTheme.accentMustard)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MapGridPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = AppTheme.secondaryGrey.withValues(alpha: 0.12)
      ..strokeWidth = 1;
    const step = 24.0;
    for (var x = 0.0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (var y = 0.0; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
