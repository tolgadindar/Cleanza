import 'package:flutter/material.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:geolocator/geolocator.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../widgets/location/safe_location_map_preview.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import 'job_tracking_screen.dart';
import 'chat_detail_screen.dart';

class EmergencyScreen extends ConsumerStatefulWidget {
  const EmergencyScreen({super.key});

  @override
  ConsumerState<EmergencyScreen> createState() => _EmergencyScreenState();
}

class _EmergencyScreenState extends ConsumerState<EmergencyScreen> with TickerProviderStateMixin {
  final Color kNavyBlue = AppTheme.backgroundOlive;
  final Color kGold = AppTheme.accentMustard;

  int _currentPhase = 0;

  // Form kontrolleri
  final _formKey = GlobalKey<FormState>();
  final _descriptionController = TextEditingController();
  String? _selectedCategory;

  // Konum
  Position? _currentPosition;
  bool _isLoadingLocation = true;
  String? _locationError;

  // Arama aşaması değişkenleri
  int _searchStep = 0;
  late AnimationController _pulseController;
  Timer? _searchTimer;
  String? _jobId;
  String? _acceptedProviderId;
  bool _isSearching = false;
  String? _lastLocationText;

  // Durum mesajları
  final List<String> _statusMessages = [
    "Konumunuz doğrulanıyor...",
    "Bölgenizdeki aktif ustalar taranıyor...",
    "Uygun usta bulundu, talep iletiliyor...",
    "Usta talebi kabul etti! Yola çıkıyor."
  ];

  @override
  void initState() {
    super.initState();

    // Radar animasyonu
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 2),
    )..repeat(reverse: true);

    // Konum al
    _getCurrentLocation();
  }

  Future<void> _getCurrentLocation() async {
    setState(() => _isLoadingLocation = true);

    try {
      final position = await _getPositionWithPermission();
      if (mounted) {
        setState(() {
          _currentPosition = position;
          _isLoadingLocation = false;
          _locationError = position == null ? (_locationError ?? "Konum alınamadı") : null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoadingLocation = false;
          _locationError = "Konum alınamadı";
        });
      }
    }
  }

  Future<Position?> _getPositionWithPermission() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      _locationError = "Konum servisleri kapalı";
      await Geolocator.openLocationSettings();
      return null;
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.deniedForever ||
        permission == LocationPermission.denied) {
      _locationError = permission == LocationPermission.deniedForever
          ? "Konum izni kalıcı olarak reddedildi"
          : "Konum izni reddedildi";
      await Geolocator.openAppSettings();
      return null;
    }

    try {
      return await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 10),
      );
    } catch (e) {
      final lastKnown = await Geolocator.getLastKnownPosition();
      if (lastKnown != null) {
        return lastKnown;
      }
      try {
        final streamPosition = await Geolocator.getPositionStream(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.high,
            distanceFilter: 0,
          ),
        ).first.timeout(const Duration(seconds: 10));
        return streamPosition;
      } catch (streamError) {
        debugPrint("Konum alınamadı: $e / $streamError");
        _locationError = "Konum alınamadı";
      }
      return null;
    }
  }

  void _startSearch() async {
    if (!_formKey.currentState!.validate()) return;
    if (_selectedCategory == null) {
      showThemedSnackBar(context, 'Lütfen kategori seçin', type: FeedbackType.error);
      return;
    }

    setState(() {
      _currentPhase = 1;
      _isSearching = true;
      _searchStep = 0;
    });

    try {
      // 1. Konum kontrolü
      _updateStep(0);

      // 2. Kullanıcı bilgilerini al
      final currentUser = FirebaseAuth.instance.currentUser;
      if (currentUser == null) {
        _showError("Giriş yapmalısınız");
        return;
      }

      final userModel = await ref.read(currentUserModelProvider.future);
      if (userModel == null) {
        _showError("Kullanıcı bilgisi alınamadı");
        return;
      }

      // 3. Yakındaki ustaları bul
      _updateStep(1);
      final firestoreService = ref.read(firestoreServiceProvider);
      final nearbyProviders = await firestoreService.getEmergencyMatchingProviders(
        category: _selectedCategory!,
        city: userModel.city,
        district: userModel.district,
      );

      if (nearbyProviders.isEmpty) {
        _showError('Bu kategori ve bölgede uygun usta bulunamadı');
        return;
      }

      // 4. Acil iş kartı oluştur
      _updateStep(2);
      final locationText = _currentPosition != null
          ? "${userModel.district ?? ''}, ${userModel.city ?? ''}"
          : (userModel.address?.isNotEmpty == true
              ? userModel.address!
              : "Konum belirtilmedi");

      _lastLocationText = locationText;

      final emergencyJob = JobCard(
        id: '',
        customerId: currentUser.uid,
        title: 'Acil: $_selectedCategory',
        description: _descriptionController.text.trim().isEmpty
            ? 'Acil durum, hemen müdahale gerekiyor.'
            : _descriptionController.text.trim(),
        category: _selectedCategory!,
        status: JobStatus.pending,
        priority: JobPriority.urgent,
        jobType: JobType.ariza,
        urgency: JobUrgency.hemen,
        materialStatus: MaterialStatus.malzemesiz,
        equipmentNeed: EquipmentNeed.gereksiz,
        paymentStatus: PaymentStatus.odemeAlinmadi,
        riskTags: [],
        location: locationText,
        city: userModel.city,
        district: userModel.district,
        coordinates: _currentPosition != null
            ? {'lat': _currentPosition!.latitude, 'lng': _currentPosition!.longitude}
            : null,
        createdAt: DateTime.now(),
      );

      // İş kartını Firestore'a kaydet
      final jobId = await firestoreService.createJob(emergencyJob);
      _jobId = jobId;

      // 5. Yakındaki ustalara bildirim gönder
      await _sendNotificationsToProviders(nearbyProviders, jobId);

      // 6. İlk kabul eden ustayı dinle
      _waitForProviderAcceptance(jobId, nearbyProviders);

    } catch (e) {
      _showError("Hata: ${e.toString()}");
    }
  }

  void _updateStep(int step) {
    if (mounted) {
      setState(() => _searchStep = step);
    }
  }

  Future<void> _sendNotificationsToProviders(List<UserModel> providers, String jobId) async {
    for (final provider in providers) {
      try {
        debugPrint('[Emergency] Bildirim gönderiliyor: ${provider.uid}');

        await FirebaseFirestore.instance.collection('emergency_notifications').add({
          'jobId': jobId,
          'providerId': provider.uid,
          'category': _selectedCategory,
          'description': _descriptionController.text.trim(),
          'status': 'pending',
          'createdAt': FieldValue.serverTimestamp(),
        });
      } catch (e) {
        debugPrint('[Emergency] Bildirim gönderme hatası: $e');
      }
    }
  }

  void _waitForProviderAcceptance(String jobId, List<UserModel> providers) {
    StreamSubscription<DocumentSnapshot>? subscription;

    final jobStream = FirebaseFirestore.instance
        .collection('jobs')
        .doc(jobId)
        .snapshots()
        .timeout(
          const Duration(minutes: 10),
          onTimeout: (sink) {
            sink.addError('Timeout: Hiçbir usta kabul etmedi');
          },
        );

    subscription = jobStream.listen((snapshot) {
      if (snapshot.exists) {
        final data = snapshot.data();
        if (data != null && data['providerId'] != null && data['status'] == 'active') {
          _searchTimer?.cancel();
          subscription?.cancel();
          _acceptedProviderId = data['providerId'];
          if (mounted) {
            _updateStep(3);
            Future.delayed(const Duration(seconds: 2), () {
              if (mounted) {
                _showSuccessDialog();
              }
            });
          }
        }
      }
    }, onError: (error) {
      subscription?.cancel();
      _showError("Bekleme süresi doldu. Lütfen tekrar deneyin.");
    });

    _searchTimer = Timer(const Duration(minutes: 10), () {
      subscription?.cancel();
      if (mounted && _acceptedProviderId == null) {
        _showError("Bekleme süresi doldu. Lütfen tekrar deneyin.");
      }
    });
  }

  void _showError(String message) {
    if (mounted) {
      setState(() {
        _isSearching = false;
        _currentPhase = 0;
      });
      showThemedDialog(
        context: context,
        title: const Text("Hata"),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text("Tamam", style: TextStyle(color: AppTheme.textCream)),
          ),
        ],
      );
    }
  }

  @override
  void dispose() {
    _pulseController.dispose();
    _searchTimer?.cancel();
    _descriptionController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kNavyBlue,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded, color: Colors.white),
          onPressed: () {
            if (_isSearching) {
              _showCancelDialog();
            } else {
              Navigator.pop(context);
            }
          },
        ),
        title: Text(
          _currentPhase == 0 ? "Acil Usta Talebi" : "Usta Aranıyor",
          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
      ),
      body: _currentPhase == 0 ? _buildFormPhase() : _buildSearchPhase(),
    );
  }

  Widget _buildFormPhase() {
    final categoriesAsync = ref.watch(categoriesProvider);

    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Acil uyarı kartı
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: kGold.withOpacity(0.15),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: kGold.withOpacity(0.5)),
              ),
              child: Row(
                children: [
                  Icon(Icons.flash_on_rounded, color: kGold, size: 32),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "Acil Usta Çağırıyorsunuz",
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.bold,
                            fontSize: 16,
                          ),
                        ),
                        SizedBox(height: 4.h),
                        Text(
                          "Yakındaki ustalar anında bilgilendirilecek",
                          style: TextStyle(
                            color: AppTheme.textCream.withOpacity(0.7),
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 24.h),

            // Kategori Seçimi
            Text(
              "Hizmet Kategorisi",
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
            ),
            SizedBox(height: 8.h),
            categoriesAsync.when(
              data: (categories) {
                return Container(
                  padding: EdgeInsets.symmetric(horizontal: 16.w),
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
                  ),
                  child: DropdownButtonHideUnderline(
                    child: DropdownButton<String>(
                      value: _selectedCategory,
                      hint: Text("Kategori seçin", style: TextStyle(color: AppTheme.textCream.withOpacity(0.5))),
                      isExpanded: true,
                      dropdownColor: AppTheme.surfaceOlive,
                      icon: Icon(Icons.keyboard_arrow_down, color: AppTheme.textCream),
                      items: categories.map((cat) {
                        return DropdownMenuItem<String>(
                          value: cat['name'] as String,
                          child: Text(cat['name'] as String, style: TextStyle(color: AppTheme.textCream)),
                        );
                      }).toList(),
                      onChanged: (value) => setState(() => _selectedCategory = value),
                    ),
                  ),
                );
              },
              loading: () => Container(
                height: 56,
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Center(child: CircularProgressIndicator(color: kGold)),
              ),
              error: (_, __) => Container(
                height: 56,
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Center(child: Text("Kategoriler yüklenemedi", style: TextStyle(color: Colors.red))),
              ),
            ),

            SizedBox(height: 20.h),

            Text(
              'Sorun Özeti',
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
            ),
            SizedBox(height: 8.h),
            TextFormField(
              controller: _descriptionController,
              maxLines: 3,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: InputDecoration(
                hintText: 'Sorunu kısaca anlatın',
                hintStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.5)),
                filled: true,
                fillColor: AppTheme.surfaceOlive,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.3)),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppTheme.accentMustard),
                ),
              ),
              validator: (value) {
                if (value == null || value.trim().length < 8) {
                  return 'Lütfen sorunu kısaca açıklayın';
                }
                return null;
              },
            ),

            SizedBox(height: 24.h),

            Text(
              'Konumunuz',
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
            ),
            SizedBox(height: 8.h),
            _isLoadingLocation
                ? SafeLocationMapPlaceholder(
                    height: 180,
                    message: 'Konum alınıyor...',
                  )
                : _currentPosition != null
                    ? SafeLocationMapPreview(
                        latitude: _currentPosition!.latitude,
                        longitude: _currentPosition!.longitude,
                        height: 180,
                        locationLabel: _lastLocationText,
                        onRetry: _getCurrentLocation,
                      )
                    : SafeLocationMapPlaceholder(
                        height: 180,
                        message: _locationError ?? 'Konum alınamadı',
                        onRetry: _getCurrentLocation,
                        onOpenSettings: Geolocator.openAppSettings,
                      ),

            SizedBox(height: 28.h),

            SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                onPressed: _startSearch,
                icon: Icon(Icons.flash_on_rounded, color: kNavyBlue),
                label: Text(
                  'Acil Usta Çağır',
                  style: TextStyle(
                    color: kNavyBlue,
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: kGold,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  elevation: 2,
                ),
              ),
            ),

            SizedBox(height: 14.h),

            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive.withValues(alpha: 0.55),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Icon(Icons.info_outline, color: AppTheme.textCream.withValues(alpha: 0.7), size: 20),
                  SizedBox(width: 12.w),
                  Expanded(
                    child: Text(
                      'Ortalama 3 saatte kapında. Usta fiyatı belirledikten sonra onaylayabilirsiniz.',
                      style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.72), fontSize: 12),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSearchPhase() {
    return Stack(
      alignment: Alignment.center,
      children: [
        // Radar halkaları
        _buildRadarRings(),

        // Orta ikon ve durum mesajı
        Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            ScaleTransition(
              scale: Tween(begin: 1.0, end: 1.1).animate(CurvedAnimation(
                parent: _pulseController,
                curve: Curves.easeInOut,
              )),
              child: Container(
                height: 100,
                width: 100,
                decoration: BoxDecoration(
                  color: kGold,
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: kGold.withOpacity(0.5),
                      blurRadius: 30,
                      spreadRadius: 10,
                    ),
                  ],
                ),
                child: const Icon(Icons.flash_on_rounded, color: Colors.white, size: 50),
              ),
            ),
            SizedBox(height: 24.h),

            // Kategori ve bütçe bilgisi
            Container(
              padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 8.h),
              decoration: BoxDecoration(
                color: Colors.white.withOpacity(0.1),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(
                _selectedCategory ?? 'Acil talep',
                style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w500),
              ),
            ),

            SizedBox(height: 16.h),

            // Durum mesajı
            Padding(
              padding: EdgeInsets.symmetric(horizontal: 40),
              child: Text(
                _statusMessages[_searchStep],
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            SizedBox(height: 10.h),
            if (_searchStep < 3)
              const SizedBox(
                width: 150,
                child: LinearProgressIndicator(
                  backgroundColor: AppTheme.surfaceOlive,
                  color: AppTheme.textCream,
                ),
              ),
          ],
        ),

        // Alt bilgi kartı
        Positioned(
          bottom: 40,
          left: 20,
          right: 20,
          child: Container(
            padding: EdgeInsets.all(20.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive.withOpacity(0.85),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppTheme.textCream.withOpacity(0.15)),
            ),
            child: Row(
              children: [
                const Icon(Icons.info_outline_rounded, color: AppTheme.textCream),
                SizedBox(width: 16.w),
                const Expanded(
                  child: Text(
                    "Ustalar bilgilendirildi. İlk kabul eden size atanacak ve ödeme sayfasına yönlendirileceksiniz.",
                    style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildRadarRings() {
    return AnimatedBuilder(
      animation: _pulseController,
      builder: (context, child) {
        return Stack(
          alignment: Alignment.center,
          children: [
            _ring(300 + (_pulseController.value * 50), 0.1),
            _ring(450 + (_pulseController.value * 50), 0.05),
            _ring(600 + (_pulseController.value * 50), 0.02),
          ],
        );
      },
    );
  }

  Widget _ring(double size, double opacity) {
    return Container(
      height: size,
      width: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white.withOpacity(opacity), width: 1),
      ),
    );
  }

  void _showSuccessDialog() async {
    if (_jobId == null || _acceptedProviderId == null) return;

    final firestoreService = ref.read(firestoreServiceProvider);
    final provider = await firestoreService.getUser(_acceptedProviderId!);

    if (!mounted) return;
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text("Usta Bulundu! 🥳", textAlign: TextAlign.center, style: TextStyle(color: AppTheme.textCream)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              radius: 40,
              backgroundColor: kGold,
              backgroundImage: provider?.photoUrl != null
                  ? NetworkImage(provider!.photoUrl!)
                  : null,
              child: provider?.photoUrl == null
                  ? const Icon(Icons.person, color: Colors.white, size: 40)
                  : null,
            ),
            SizedBox(height: 12.h),
            Text(
              provider?.displayName ?? "Usta",
              textAlign: TextAlign.center,
              style: TextStyle(fontWeight: FontWeight.bold, color: AppTheme.textCream, fontSize: 18),
            ),
            SizedBox(height: 8.h),
            Text(
              'Usta talebi kabul etti. Fiyat ustadan geldiğinde sohbet üzerinden onaylayabilirsiniz.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8)),
            ),
            SizedBox(height: 4.h),
            Text(
              'Ortalama 3 saatte kapında.',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.6), fontSize: 12),
            ),
            SizedBox(height: 16.h),
          ],
        ),
        actions: [
          Column(
            children: [
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: kGold,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  onPressed: () {
                    Navigator.pop(context);
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (context) => ChatDetailScreen(
                          receiverId: _acceptedProviderId!,
                          receiverName: provider?.displayName,
                          jobId: _jobId!,
                        ),
                      ),
                    );
                  },
                  icon: Icon(Icons.chat_bubble_outline, color: kNavyBlue),
                  label: Text('Sohbete Başla', style: TextStyle(color: kNavyBlue, fontWeight: FontWeight.bold)),
                ),
              ),
              SizedBox(height: 8.h),
              TextButton(
                onPressed: () {
                  Navigator.pop(context);
                  Navigator.pushReplacement(
                    context,
                    MaterialPageRoute(
                      builder: (context) => JobTrackingScreen(jobId: _jobId!),
                    ),
                  );
                },
                child: const Text('İşi Takip Et', style: TextStyle(color: AppTheme.textCream)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _showCancelDialog() {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text("Arama İptal Edilsin mi?", style: TextStyle(color: AppTheme.textCream)),
        content: Text("Acil usta araması iptal edilecek.", style: TextStyle(color: AppTheme.textCream.withOpacity(0.8))),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text("Hayır", style: TextStyle(color: AppTheme.textCream)),
          ),
          ElevatedButton(
            onPressed: () {
              _searchTimer?.cancel();
              setState(() {
                _isSearching = false;
                _currentPhase = 0;
              });
              Navigator.pop(context);
            },
            style: ElevatedButton.styleFrom(backgroundColor: kGold),
            child: Text("Evet, İptal Et", style: TextStyle(color: kNavyBlue)),
          ),
        ],
      ),
    );
  }
}
