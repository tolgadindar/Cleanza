import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import '../core/theme/app_theme.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../core/time/turkish_relative_time.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';

class JobTrackingScreen extends ConsumerStatefulWidget {
  final String jobId;

  const JobTrackingScreen({super.key, required this.jobId});

  @override
  ConsumerState<JobTrackingScreen> createState() => _JobTrackingScreenState();
}

class _JobTrackingScreenState extends ConsumerState<JobTrackingScreen> {
  static const Color kNavyBlue = Color(0xFF2F3E2E);
  GoogleMapController? _mapController;

  String _timeAgo(DateTime time) => TurkishRelativeTime.format(time);

  LatLng _fallbackCenter() {
    return const LatLng(41.0082, 28.9784);
  }

  LatLng? _customerLatLng(JobCard job) {
    final coords = job.coordinates;
    if (coords == null) return null;
    final lat = coords['lat'];
    final lng = coords['lng'];
    if (lat == null || lng == null) return null;
    return LatLng(lat, lng);
  }

  LatLng? _providerLatLng(Map<String, dynamic>? data) {
    if (data == null) return null;
    final position = data['position'];
    if (position is Map) {
      final lat = (position['lat'] as num?)?.toDouble();
      final lng = (position['lng'] as num?)?.toDouble();
      if (lat != null && lng != null) return LatLng(lat, lng);
    }
    return null;
  }

  DateTime? _updatedAt(Map<String, dynamic>? data) {
    if (data == null) return null;
    final raw = data['updatedAt'];
    if (raw is Timestamp) return raw.toDate();
    return null;
  }

  Set<Marker> _buildMarkers({
    required LatLng? customerLatLng,
    required LatLng? providerLatLng,
  }) {
    final markers = <Marker>{};
    if (customerLatLng != null) {
      markers.add(
        Marker(
          markerId: const MarkerId('customer'),
          position: customerLatLng,
          infoWindow: const InfoWindow(title: 'Müşteri'),
          icon: BitmapDescriptor.defaultMarkerWithHue(
            BitmapDescriptor.hueAzure,
          ),
        ),
      );
    }
    if (providerLatLng != null) {
      markers.add(
        Marker(
          markerId: const MarkerId('provider'),
          position: providerLatLng,
          infoWindow: const InfoWindow(title: 'Usta'),
          icon: BitmapDescriptor.defaultMarkerWithHue(
            BitmapDescriptor.hueOrange,
          ),
        ),
      );
    }
    return markers;
  }

  void _moveCamera(LatLng target) {
    _mapController?.animateCamera(CameraUpdate.newLatLng(target));
  }

  @override
  Widget build(BuildContext context) {
    final firestoreService = ref.watch(firestoreServiceProvider);
    final jobAsync = ref.watch(jobByIdProvider(widget.jobId));

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Usta Takibi',
      ),
      body: jobAsync.when(
        data: (job) {
          if (job == null) {
            return const Center(child: Text('İş bulunamadı.'));
          }
          return StreamBuilder<Map<String, dynamic>?>(
            stream: firestoreService.watchJobProviderLocation(widget.jobId),
            builder: (context, snapshot) {
              final providerData = snapshot.data;
              final customerLatLng = _customerLatLng(job);
              final providerLatLng = _providerLatLng(providerData);
              final updatedAt = _updatedAt(providerData);
              final markers = _buildMarkers(
                customerLatLng: customerLatLng,
                providerLatLng: providerLatLng,
              );

              final initialTarget =
                  providerLatLng ?? customerLatLng ?? _fallbackCenter();

              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (!mounted) return;
                if (providerLatLng != null) {
                  _moveCamera(providerLatLng);
                } else if (customerLatLng != null) {
                  _moveCamera(customerLatLng);
                }
              });

              return Stack(
                children: [
                  GoogleMap(
                    initialCameraPosition: CameraPosition(
                      target: initialTarget,
                      zoom: 14,
                    ),
                    markers: markers,
                    onMapCreated: (controller) => _mapController = controller,
                    myLocationEnabled: false,
                    myLocationButtonEnabled: false,
                    zoomControlsEnabled: false,
                  ),
                  Positioned(
                    bottom: 0,
                    left: 0,
                    right: 0,
                    child: Container(
                      padding: EdgeInsets.all(24.w),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: const BorderRadius.vertical(
                          top: Radius.circular(30),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withOpacity(0.1),
                            blurRadius: 20,
                            offset: const Offset(0, -5),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    "Konum Durumu",
                                    style: TextStyle(
                                      color: Colors.grey[500],
                                      fontSize: 12,
                                    ),
                                  ),
                                  Text(
                                    providerLatLng != null
                                        ? (updatedAt != null
                                              ? "Son güncelleme: ${_timeAgo(updatedAt)}"
                                              : "Canlı takip aktif")
                                        : "Usta konumu bekleniyor",
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: kNavyBlue,
                                    ),
                                  ),
                                ],
                              ),
                              Container(
                                padding: EdgeInsets.all(12.w),
                                decoration: BoxDecoration(
                                  color: kNavyBlue.withOpacity(0.1),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.phone,
                                  color: kNavyBlue,
                                ),
                              ),
                            ],
                          ),
                          SizedBox(height: 16.h),
                          const Divider(),
                          SizedBox(height: 10.h),
                          Row(
                            children: [
                              CircleAvatar(
                                radius: 24,
                                backgroundColor: AppTheme.secondaryGrey,
                                child: Icon(Icons.person, color: Colors.white),
                              ),
                              SizedBox(width: 12.w),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    "Usta",
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 16,
                                    ),
                                  ),
                                  Text(
                                    providerLatLng != null
                                        ? "Konum paylaşıyor"
                                        : "Konum bekleniyor...",
                                    style: TextStyle(
                                      color: Colors.grey[500],
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) => Center(child: Text('Hata: $err')),
      ),
    );
  }
}
