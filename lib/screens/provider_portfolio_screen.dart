import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'dart:io';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../utils/feedback_utils.dart';

class ProviderPortfolioScreen extends ConsumerStatefulWidget {
  const ProviderPortfolioScreen({super.key});

  @override
  ConsumerState<ProviderPortfolioScreen> createState() =>
      _ProviderPortfolioScreenState();
}

class _ProviderPortfolioScreenState
    extends ConsumerState<ProviderPortfolioScreen> {
  bool _isUploading = false;

  Future<void> _addPortfolioItem() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      showThemedSnackBar(
        context,
        "Giriş yapmalısınız",
        type: FeedbackType.error,
      );
      return;
    }

    // Fotoğraf seç
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 85,
    );
    if (picked == null) return;

    // Başlık ve açıklama için dialog göster
    final result = await _showAddDialog();
    if (result == null) return;

    setState(() => _isUploading = true);

    try {
      // Fotoğrafı yükle
      final file = File(picked.path);
      final timestamp = DateTime.now().millisecondsSinceEpoch;
      final storageRef = FirebaseStorage.instance.ref().child(
        'users/${user.uid}/portfolio/$timestamp.jpg',
      );

      final bytes = await file.readAsBytes();
      final uploadTask = storageRef.putData(
        bytes,
        SettableMetadata(contentType: 'image/jpeg'),
      );
      final snapshot = await uploadTask; // await task directly
      final imageUrl = await snapshot.ref.getDownloadURL();

      // Firestore'a kaydet
      final firestoreService = ref.read(firestoreServiceProvider);
      await firestoreService.addPortfolioItem(
        providerId: user.uid,
        imageUrl: imageUrl,
        title: result['title']!,
        description: result['description'],
      );

      if (mounted) {
        showThemedSnackBar(
          context,
          "Portfolyo eklendi!",
          type: FeedbackType.success,
        );
      }
    } on FirebaseException catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          "Yükleme hatası: ${e.message}",
          type: FeedbackType.error,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() => _isUploading = false);
      }
    }
  }

  Future<Map<String, String?>?> _showAddDialog() async {
    final titleController = TextEditingController();
    final descController = TextEditingController();

    return await showDialog<Map<String, String?>>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          "Portfolyo Ekle",
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleController,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: "İş Başlığı *",
                  hintText: "Örn: Mutfak Tadilat",
                  labelStyle: TextStyle(
                    color: AppTheme.textCream.withOpacity(0.8),
                  ),
                  hintStyle: TextStyle(
                    color: AppTheme.textCream.withOpacity(0.5),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(
                      color: AppTheme.secondaryGrey.withOpacity(0.4),
                    ),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: AppTheme.accentMustard),
                  ),
                ),
              ),
              SizedBox(height: 16.h),
              TextField(
                controller: descController,
                maxLines: 3,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  labelText: "Açıklama",
                  hintText: "Yapılan işin detayları...",
                  labelStyle: TextStyle(
                    color: AppTheme.textCream.withOpacity(0.8),
                  ),
                  hintStyle: TextStyle(
                    color: AppTheme.textCream.withOpacity(0.5),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(
                      color: AppTheme.secondaryGrey.withOpacity(0.4),
                    ),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: AppTheme.accentMustard),
                  ),
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(
              "İptal",
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
            ),
          ),
          ElevatedButton(
            onPressed: () {
              if (titleController.text.trim().isEmpty) {
                showThemedSnackBar(
                  context,
                  "Başlık zorunludur",
                  type: FeedbackType.warning,
                );
                return;
              }
              Navigator.pop(context, {
                'title': titleController.text.trim(),
                'description': descController.text.trim().isNotEmpty
                    ? descController.text.trim()
                    : null,
              });
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.textCream,
            ),
            child: const Text("Ekle"),
          ),
        ],
      ),
    );
  }

  Future<void> _deleteItem(String itemId, String imageUrl) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          "Silmek istediğinize emin misiniz?",
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: const Text(
          "Bu işlem geri alınamaz.",
          style: TextStyle(color: AppTheme.textCream),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text(
              "İptal",
              style: TextStyle(color: AppTheme.textCream),
            ),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, true),
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
            child: const Text("Sil", style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );

    if (confirm != true) return;

    try {
      // Firestore'dan sil
      final firestoreService = ref.read(firestoreServiceProvider);
      await firestoreService.deletePortfolioItem(itemId);

      // Storage'dan sil (opsiyonel, hata olsa bile devam et)
      try {
        final storageRef = FirebaseStorage.instance.refFromURL(imageUrl);
        await storageRef.delete();
      } catch (_) {}

      if (mounted) {
        showThemedSnackBar(context, "Silindi", type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, "Silinemedi: $e", type: FeedbackType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final currentUser = FirebaseAuth.instance.currentUser;

    if (currentUser == null) {
      return Scaffold(
        backgroundColor: colorScheme.background,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.provider,
          title: 'Portfolyo',
        ),
        body: Center(
          child: Text(
            "Giriş yapmalısınız",
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final portfolioAsync = ref.watch(
      providerPortfolioProvider(currentUser.uid),
    );

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Portfolyo Yönetimi',
      ),
      body: portfolioAsync.when(
        data: (items) {
          if (items.isEmpty) {
            return _buildEmptyState(colorScheme);
          }
          return _buildPortfolioGrid(items);
        },
        loading: () =>
            Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (err, _) => Center(
          child: Text(
            "Hata: $err",
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _isUploading ? null : _addPortfolioItem,
        backgroundColor: _isUploading ? Colors.grey : AppTheme.accentMustard,
        icon: _isUploading
            ? const SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(
                  color: Colors.white,
                  strokeWidth: 2,
                ),
              )
            : const Icon(Icons.add_photo_alternate, color: AppTheme.textCream),
        label: Text(
          _isUploading ? "Yükleniyor..." : "Fotoğraf Ekle",
          style: const TextStyle(color: AppTheme.textCream),
        ),
      ),
    );
  }

  Widget _buildEmptyState(ColorScheme colorScheme) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(24.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            "Tamamladığınız İşler",
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: colorScheme.onBackground,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            "Müşteriler çalışmalarınızı görebilir ve size güvenebilir",
            style: TextStyle(
              color: colorScheme.onBackground.withOpacity(0.75),
              fontSize: 13,
            ),
          ),
          SizedBox(height: 24.h),
          Container(
            padding: EdgeInsets.all(40.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppTheme.secondaryGrey.withOpacity(0.3),
              ),
            ),
            child: Column(
              children: [
                Icon(
                  Icons.photo_library_outlined,
                  size: 64,
                  color: AppTheme.secondaryGrey,
                ),
                SizedBox(height: 16.h),
                Text(
                  "Henüz portfolyo fotoğrafı yok",
                  style: TextStyle(
                    color: colorScheme.onSurface,
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                  textAlign: TextAlign.center,
                ),
                SizedBox(height: 8.h),
                Text(
                  "Tamamladığınız işlerin fotoğraflarını ekleyerek\nmüşterilere yeteneğinizi gösterin",
                  style: TextStyle(
                    color: colorScheme.onSurface.withOpacity(0.8),
                    fontSize: 13,
                  ),
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPortfolioGrid(List<Map<String, dynamic>> items) {
    return Padding(
      padding: EdgeInsets.all(16.w),
      child: GridView.builder(
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          childAspectRatio: 0.75,
        ),
        itemCount: items.length,
        itemBuilder: (context, index) {
          final item = items[index];
          return _buildPortfolioCard(item);
        },
      ),
    );
  }

  Widget _buildPortfolioCard(Map<String, dynamic> item) {
    final imageUrl = item['imageUrl'] as String? ?? '';
    final title = item['title'] as String? ?? 'İsimsiz';
    final description = item['description'] as String?;
    final itemId = item['id'] as String;

    return GestureDetector(
      onTap: () => _showDetailDialog(item),
      child: Container(
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Fotoğraf
            Expanded(
              child: Stack(
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(12),
                    ),
                    child: Image.network(
                      imageUrl,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        color: Colors.grey.shade800,
                        child: Center(
                          child: Icon(Icons.broken_image, color: Colors.grey),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    top: 4,
                    right: 4,
                    child: IconButton(
                      onPressed: () => _deleteItem(itemId, imageUrl),
                      icon: Container(
                        padding: EdgeInsets.all(4.w),
                        decoration: const BoxDecoration(
                          color: Colors.red,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.delete,
                          color: Colors.white,
                          size: 16,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            // Başlık ve Açıklama
            Padding(
              padding: EdgeInsets.all(8.w),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 13,
                      color: AppTheme.textCream,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  if (description != null && description.isNotEmpty) ...[
                    SizedBox(height: 2.h),
                    Text(
                      description,
                      style: TextStyle(
                        fontSize: 11,
                        color: AppTheme.textCream.withOpacity(0.7),
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showDetailDialog(Map<String, dynamic> item) {
    final imageUrl = item['imageUrl'] as String? ?? '';
    final title = item['title'] as String? ?? 'İsimsiz';
    final description = item['description'] as String?;

    showDialog(
      context: context,
      builder: (context) => Dialog(
        backgroundColor: AppTheme.surfaceOlive,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: const BorderRadius.vertical(
                top: Radius.circular(12),
              ),
              child: Image.network(
                imageUrl,
                width: double.infinity,
                height: 300,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => Container(
                  height: 200,
                  color: Colors.grey.shade800,
                  child: Center(
                    child: Icon(
                      Icons.broken_image,
                      color: Colors.grey,
                      size: 50,
                    ),
                  ),
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.all(16.w),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.textCream,
                    ),
                  ),
                  if (description != null && description.isNotEmpty) ...[
                    SizedBox(height: 8.h),
                    Text(
                      description,
                      style: TextStyle(
                        color: AppTheme.textCream.withOpacity(0.8),
                      ),
                    ),
                  ],
                  SizedBox(height: 16.h),
                  SizedBox(
                    width: double.infinity,
                    child: TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text(
                        "Kapat",
                        style: TextStyle(color: AppTheme.textCream),
                      ),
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
}
