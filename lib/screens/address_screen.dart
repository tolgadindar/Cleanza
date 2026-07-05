import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:uuid/uuid.dart';
import '../core/theme/app_theme.dart';
import '../models/user_model.dart';
import '../models/address_model.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../utils/feedback_utils.dart';
import '../widgets/marketplace/structured_address_fields.dart';

class AddressScreen extends ConsumerStatefulWidget {
  const AddressScreen({super.key});

  @override
  ConsumerState<AddressScreen> createState() => _AddressScreenState();
}

class _AddressScreenState extends ConsumerState<AddressScreen> {
  
  void _showAddressDialog({AddressModel? addressToEdit}) {
    final titleController = TextEditingController(text: addressToEdit?.title);
    final formKey = GlobalKey<FormState>();
    var addressSelection = StructuredAddressSelection(
      city: addressToEdit?.city,
      district: addressToEdit?.district,
      neighborhood: addressToEdit?.neighborhood,
      fullAddress: addressToEdit?.fullAddress,
    );

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20, 
          right: 20, 
          top: 20
        ),
        child: Form(
          key: formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  addressToEdit == null ? "Yeni Adres Ekle" : "Adresi Düzenle",
                  style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppTheme.textCream),
                ),
                SizedBox(height: 20.h),
                TextFormField(
                  controller: titleController,
                  style: const TextStyle(color: AppTheme.textCream),
                  decoration: _inputDecoration("Adres Başlığı (örn: Ev, Ofis)"),
                  validator: (v) => v!.isEmpty ? "Başlık giriniz" : null,
                ),
                SizedBox(height: 16.h),
                StructuredAddressFields(
                  initialCity: addressToEdit?.city,
                  initialDistrict: addressToEdit?.district,
                  initialNeighborhood: addressToEdit?.neighborhood,
                  initialFullAddress: addressToEdit?.fullAddress,
                  onChanged: (selection) => addressSelection = selection,
                ),
                SizedBox(height: 20.h),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: () async {
                      if (!formKey.currentState!.validate()) return;
                      final validationError = addressSelection.validate(requireFullAddress: true);
                      if (validationError != null) {
                        showThemedSnackBar(context, validationError, type: FeedbackType.error);
                        return;
                      }
                      Navigator.pop(context);
                      await _saveAddress(
                        editingId: addressToEdit?.id,
                        title: titleController.text,
                        city: addressSelection.city!,
                        district: addressSelection.district!,
                        neighborhood: addressSelection.neighborhood,
                        fullAddress: addressSelection.fullAddress!,
                      );
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: const Text("Kaydet", style: TextStyle(fontWeight: FontWeight.bold)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(String label) {
    return InputDecoration(
      labelText: label,
      labelStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
      filled: true,
      fillColor: AppTheme.backgroundOlive.withOpacity(0.5),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
    );
  }

  Future<void> _saveAddress({
    String? editingId,
    required String title,
    required String city,
    required String district,
    String? neighborhood,
    required String fullAddress,
  }) async {
    try {
      final user = await ref.read(currentUserModelProvider.future);
      if (user == null) return;

      List<AddressModel> currentAddresses = List.from(user.savedAddresses ?? []);

      if (editingId != null) {
        // Düzenleme
        final index = currentAddresses.indexWhere((a) => a.id == editingId);
        if (index != -1) {
          currentAddresses[index] = currentAddresses[index].copyWith(
            title: title,
            city: city,
            district: district,
            neighborhood: neighborhood,
            fullAddress: fullAddress,
          );
        }
      } else {
        // Yeni Ekleme
        final newAddress = AddressModel(
          id: const Uuid().v4(),
          title: title,
          city: city,
          district: district,
          neighborhood: neighborhood,
          fullAddress: fullAddress,
          isDefault: currentAddresses.isEmpty, // İlk adres varsayılan olsun
        );
        currentAddresses.add(newAddress);
      }

      final updatedUser = user.copyWith(savedAddresses: currentAddresses);
      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);
      
      if (mounted) {
        showThemedSnackBar(context, "Adres başarıyla kaydedildi", type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
      }
    }
  }

  Future<void> _deleteAddress(String id) async {
    try {
      final user = await ref.read(currentUserModelProvider.future);
      if (user == null) return;

      List<AddressModel> currentAddresses = List.from(user.savedAddresses ?? []);
      currentAddresses.removeWhere((a) => a.id == id);

      final updatedUser = user.copyWith(savedAddresses: currentAddresses);
      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider);
    } catch (e) {
      // Hata yönetimi
    }
  }
  
  Future<void> _setDefaultAddress(AddressModel address) async {
    try {
        final user = await ref.read(currentUserModelProvider.future);
        if (user == null) return;

        // 1. savedAddresses listesinin güncellenmesi (isDefault flag)
        List<AddressModel> currentAddresses = List.from(user.savedAddresses ?? []);
        currentAddresses = currentAddresses.map((a) => a.copyWith(isDefault: a.id == address.id)).toList();
        
        // 2. Ana User modelindeki düz string alanların (city, district, address) güncellenmesi
        // Böylece uygulamanın geri kalanındaki tekil adres kullanımı bozulmaz.
        final updatedUser = user.copyWith(
            savedAddresses: currentAddresses,
            city: address.city,
            district: address.district,
            address: address.fullAddress,
            // location: address.location // Eğer latitude/longitude varsa onu da güncellemek gerekir
        );
        
        await ref.read(firestoreServiceProvider).updateUser(updatedUser);
        ref.invalidate(currentUserModelProvider);
                 if (mounted) {
        showThemedSnackBar(context, "Varsayılan adres güncellendi", type: FeedbackType.success);
      }
    } catch (e) {
        if (mounted) {
        showThemedSnackBar(context, "Hata: $e", type: FeedbackType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text("Adreslerim"),
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => _showAddressDialog(),
        backgroundColor: AppTheme.accentMustard,
        child: const Icon(Icons.add, color: AppTheme.backgroundOlive),
      ),
      body: userAsync.when(
        data: (user) {
          final addresses = user?.savedAddresses ?? [];
          
          if (addresses.isEmpty) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(Icons.location_off, size: 64, color: AppTheme.secondaryGrey),
                  SizedBox(height: 16.h),
                  const Text("Kayıtlı adresiniz yok", style: TextStyle(color: AppTheme.textCream)),
                ],
              ),
            );
          }

          return ListView.builder(
            padding: EdgeInsets.all(16.w),
            itemCount: addresses.length,
            itemBuilder: (context, index) {
              final address = addresses[index];
              return Card(
                color: AppTheme.surfaceOlive,
                margin: EdgeInsets.only(bottom: 12.h),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: address.isDefault ? AppTheme.accentMustard : Colors.transparent)),
                child: ListTile(
                  leading: Icon(
                    address.title.toLowerCase().contains('ev') ? Icons.home : Icons.work,
                    color: AppTheme.accentMustard,
                  ),
                  title: Text(address.title, style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold)),
                  subtitle: Text(
                    "${address.fullAddress}\n${address.neighborhood ?? ''}${address.neighborhood != null ? ', ' : ''}${address.district} / ${address.city}",
                    style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
                  ),
                  isThreeLine: true,
                  trailing: PopupMenuButton<String>(
                    iconColor: AppTheme.textCream,
                    onSelected: (value) {
                      if (value == 'edit') _showAddressDialog(addressToEdit: address);
                      if (value == 'delete') _deleteAddress(address.id);
                      if (value == 'default') _setDefaultAddress(address);
                    },
                    itemBuilder: (context) => [
                      if (!address.isDefault)
                          const PopupMenuItem(value: 'default', child: Text("Varsayılan Yap")),
                      const PopupMenuItem(value: 'edit', child: Text("Düzenle")),
                      const PopupMenuItem(value: 'delete', child: Text("Sil", style: TextStyle(color: Colors.red))),
                    ],
                  ),
                  onTap: () {
                      // Seçim yapıp geri dönmek için (HomeScreen'den çağrıldıysa)
                      // Navigator.pop(context, address); yapabiliriz ama
                      // şu an adres yönetim ekranı olarak tasarladım.
                      _setDefaultAddress(address);
                  },
                ),
              );
            },
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text("Hata: $e")),
      ),
    );
  }
}
