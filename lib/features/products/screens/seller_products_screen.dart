import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/errors/safe_user_error.dart';
import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';
import 'seller_product_orders_screen.dart';

String _errorText(Object e, String fallback) =>
    e is FirebaseFunctionsException ? (e.message ?? fallback) : SafeUserError.messageFor(e);

const _listingStatusLabels = {
  'pending_review': 'Onay bekliyor',
  'active': 'Yayında',
  'paused': 'Durduruldu',
  'rejected': 'Reddedildi',
};

/// Satıcı (usta): "Ürünlerim". Bu ekranlar yalnız ustanın kendi tutarlarını
/// gösterir — müşteriye giden fiyat ve Cleanza payı burada YOK.
class SellerProductsScreen extends ConsumerWidget {
  const SellerProductsScreen({super.key, this.embedded = false});

  /// Usta alt menüsündeki "Ürünlerim" sekmesi: başlık kabuktan gelir.
  final bool embedded;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final service = ref.read(productMarketplaceServiceProvider);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: embedded ? null : const CleanzaWorkspaceAppBar(title: 'Ürünlerim'),
      body: user == null
          ? Center(child: mutedText('Giriş yapın.'))
          : StreamBuilder<String?>(
              stream: service.watchSellerCapabilityStatus(user.uid),
              builder: (context, cap) {
                if (!cap.hasData && !cap.hasError && cap.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }
                // Açık pazaryeri (8 Ara): başvuru yok — onaylı her usta satar.
                // Sunucu aynası: productSellerAllowed (product_order_core.ts).
                final status = cap.hasError ? null : cap.data;
                final access = ProductMarketplace.sellerAccess(
                  isApprovedProvider: user.isApprovedProvider,
                  capabilityStatus: status,
                );
                if (access != SellerAccess.allowed) return _NotEligibleCard(access: access);
                return _SellerHub(uid: user.uid);
              },
            ),
    );
  }
}

class _NotEligibleCard extends StatelessWidget {
  const _NotEligibleCard({required this.access});
  final SellerAccess access;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SectionCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              titleText('Montaj dahil ürün satışı (İzmir)'),
              const SizedBox(height: 8),
              mutedText("Ürünlerinizi Cleanza'da montaj dahil satın: elektrik, klima, beyaz eşya, "
                  'su arıtma, tesisat, kilit, montaj, kapı ve dolap. Sıfır ya da uygun kategorilerde 2. el. '
                  'Müşteri ödemeyi yapar, siz siparişi onaylayıp takarsınız; tutarınız montaj onayından '
                  'sonra hesabınıza geçer.'),
              const SizedBox(height: 16),
              access == SellerAccess.blocked
                  ? Text('Ürün satışınız Cleanza tarafından durduruldu. Destek ile iletişime geçin.',
                      style: TextStyle(color: CleanzaColors.error))
                  : mutedText('Usta hesabınız onaylanınca bu ekrandan hemen ürün ekleyebilirsiniz; '
                      'ayrı başvuru gerekmez.'),
            ],
          ),
        ),
      ],
    );
  }
}

/// CRM "usta adına ürün ekle": ekip üyesi ustanın WhatsApp'tan gönderdiği
/// fotoğraf ve fiyatlarla Ürünlerim'i doldurur. Aynı form ve kurallar;
/// sunucu `providers.approve` yetkisini ve ustanın satıcı uygunluğunu doğrular,
/// ürün yine onaya düşer, ustaya bildirim gider.
class StaffSellerProductsScreen extends StatelessWidget {
  const StaffSellerProductsScreen({super.key, required this.providerId, this.providerName});
  final String providerId;
  final String? providerName;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(title: 'Ürünleri: ${providerName ?? 'Usta'}'),
      body: _SellerHub(uid: providerId, onBehalfOfUid: providerId),
    );
  }
}

class _SellerHub extends ConsumerWidget {
  const _SellerHub({required this.uid, this.onBehalfOfUid});
  final String uid;

  /// Doluysa ekip usta adına çalışıyor (siparişler ve yayın/stok düğmeleri
  /// ustanın kendisine kalır).
  final String? onBehalfOfUid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final service = ref.read(productMarketplaceServiceProvider);
    return StreamBuilder<List<ProductListing>>(
      stream: service.watchSellerListings(uid),
      builder: (context, snap) {
        final listings = [...?snap.data]..sort((a, b) => a.title.compareTo(b.title));
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (onBehalfOfUid != null) ...[
              SectionCard(
                child: mutedText('Usta adına düzenliyorsunuz. Fotoğrafları ve fiyatları ustadan alın; '
                    'fiyat ustaya ödenecek tutardır. Kaydedilen ürün onaya düşer ve ustaya bildirim gider.'),
              ),
              const SizedBox(height: 12),
            ],
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => SellerProductEditScreen(onBehalfOfUid: onBehalfOfUid),
                  )),
                  icon: const Icon(Icons.add),
                  label: const Text('Ürün ekle'),
                ),
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => SellerInstallZonesScreen(onBehalfOfUid: onBehalfOfUid),
                  )),
                  icon: const Icon(Icons.map_outlined),
                  label: Text(onBehalfOfUid == null ? 'Montaj ilçelerim' : 'Montaj ilçeleri'),
                ),
                if (onBehalfOfUid == null)
                  OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => const SellerProductOrdersScreen(),
                  )),
                  icon: const Icon(Icons.receipt_long_outlined),
                  label: const Text('Siparişlerim'),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (!snap.hasData)
              const Center(child: CircularProgressIndicator())
            else if (listings.isEmpty)
              mutedText('Henüz ürün eklemediniz. Montaj ilçelerinizi ve ilk ürününüzü ekleyin.')
            else
              ...listings.map((l) => _SellerListingTile(listing: l, onBehalfOfUid: onBehalfOfUid)),
          ],
        );
      },
    );
  }
}

class _SellerListingTile extends ConsumerStatefulWidget {
  const _SellerListingTile({required this.listing, this.onBehalfOfUid});
  final ProductListing listing;
  final String? onBehalfOfUid;

  @override
  ConsumerState<_SellerListingTile> createState() => _SellerListingTileState();
}

class _SellerListingTileState extends ConsumerState<_SellerListingTile> {
  bool _busy = false;

  Future<void> _act(String action) async {
    setState(() => _busy = true);
    try {
      await ref.read(productMarketplaceServiceProvider).setAvailability(widget.listing.id, action);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Güncellenemedi.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = widget.listing;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: SectionCard(
        padding: const EdgeInsets.all(10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                SizedBox(width: 64, child: ProductImage(url: l.images.firstOrNull, height: 64, radius: 8, productType: l.productType)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(l.title, style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 4),
                      Text(
                        [
                          _listingStatusLabels[l.status] ?? l.status,
                          l.inStock ? 'Stokta' : 'Stokta yok',
                          if (l.salesCount > 0) '${l.salesCount} satış',
                        ].join(' · '),
                        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                      ),
                      if (l.status == 'rejected' && (l.rejectionReason ?? '').isNotEmpty)
                        Text('Red nedeni: ${l.rejectionReason}',
                            style: TextStyle(color: CleanzaColors.error, fontSize: 12)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 4,
              children: [
                TextButton(
                  onPressed: _busy
                      ? null
                      : () => Navigator.of(context).push(MaterialPageRoute<void>(
                            builder: (_) => SellerProductEditScreen(listing: l, onBehalfOfUid: widget.onBehalfOfUid),
                          )),
                  child: const Text('Düzenle'),
                ),
                // Yayın/stok düğmeleri ustada kalır (sunucu yalnız sahibine izin verir).
                if (widget.onBehalfOfUid == null) ...[
                if (l.status == 'active')
                  TextButton(onPressed: _busy ? null : () => _act('pause'), child: const Text('Durdur')),
                if (l.status == 'paused' && l.approvedAt != null)
                  TextButton(onPressed: _busy ? null : () => _act('activate'), child: const Text('Yayına al')),
                TextButton(
                  onPressed: _busy ? null : () => _act(l.inStock ? 'out_of_stock' : 'in_stock'),
                  child: Text(l.inStock ? 'Stok bitti' : 'Stoğa geldi'),
                ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Ürün ekle / düzenle. Fiyatlar ustanın kendi tutarıdır (Cleanza hizmet
/// bedeli müşteriye ayrıca eklenir). Düzenleme ürünü yeniden onaya gönderir.
class SellerProductEditScreen extends ConsumerStatefulWidget {
  const SellerProductEditScreen({super.key, this.listing, this.onBehalfOfUid});
  final ProductListing? listing;

  /// CRM: ekip usta adına giriyor (görseller ustanın klasörüne yüklenir).
  final String? onBehalfOfUid;

  @override
  ConsumerState<SellerProductEditScreen> createState() => _SellerProductEditScreenState();
}

class _SellerProductEditScreenState extends ConsumerState<SellerProductEditScreen> {
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _dimensions = TextEditingController();
  final _price = TextEditingController();
  final _extraFee = TextEditingController(text: '0');
  final _usageMonths = TextEditingController();
  final _defects = TextEditingController();
  final _warrantyMonths =
      TextEditingController(text: '${ProductMarketplace.minUsedWarrantyMonths}');
  late final String _listingKey =
      widget.listing?.id ?? 'new_${DateTime.now().millisecondsSinceEpoch}';
  String _type = ProductMarketplace.defaultType;
  String _subType =
      ProductMarketplace.typeInfo(ProductMarketplace.defaultType).subTypes.keys.first;
  bool _inStock = true;

  /// 'new' | 'used' — 2. el yalnız `allowsUsed` türlerde seçilebilir.
  String _condition = 'new';
  final List<String> _images = [];
  bool _busy = false;
  bool _uploading = false;

  @override
  void initState() {
    super.initState();
    final l = widget.listing;
    if (l != null) {
      _title.text = l.title;
      _description.text = l.description;
      _dimensions.text = l.dimensions;
      if (ProductMarketplace.types.containsKey(l.productType)) {
        _type = l.productType;
        final subTypes = ProductMarketplace.typeInfo(_type).subTypes;
        _subType = subTypes.containsKey(l.subType) ? l.subType : subTypes.keys.first;
      }
      _inStock = l.inStock;
      _condition = l.isUsed && ProductMarketplace.typeInfo(_type).allowsUsed ? 'used' : 'new';
      final used = l.usedDetails;
      if (used != null) {
        _usageMonths.text = '${used.usageMonths}';
        _defects.text = used.defects;
        _warrantyMonths.text = '${used.warrantyMonths}';
      }
      _images.addAll(l.images);
      ref.read(productMarketplaceServiceProvider).sellerPrices(l.id).then((p) {
        if (!mounted) return;
        setState(() {
          _price.text = _plain(p['productPrice']);
          _extraFee.text = _plain(p['extraInstallFee'] ?? 0);
        });
      });
    }
  }

  static String _plain(dynamic v) {
    final n = v is num ? v : num.tryParse('$v') ?? 0;
    return n % 1 == 0 ? n.toInt().toString() : n.toString();
  }

  @override
  void dispose() {
    for (final c in [
      _title,
      _description,
      _dimensions,
      _price,
      _extraFee,
      _usageMonths,
      _defects,
      _warrantyMonths,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickImages() async {
    final uid = widget.onBehalfOfUid ?? ref.read(currentUserModelProvider).valueOrNull?.uid;
    if (uid == null) return;
    final files = await ImagePicker().pickMultiImage(maxWidth: 1600, imageQuality: 85);
    if (files.isEmpty) return;
    setState(() => _uploading = true);
    try {
      for (final f in files) {
        if (_images.length >= ProductMarketplace.maxImages) break;
        final url = await ref
            .read(productMarketplaceServiceProvider)
            .uploadListingImage(uid: uid, listingKey: _listingKey, file: f);
        if (!mounted) return;
        setState(() => _images.add(url));
      }
    } catch (e) {
      if (mounted) showThemedSnackBar(context, 'Görsel yüklenemedi.', type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _save() async {
    final price = double.tryParse(_price.text.replaceAll(',', '.').trim());
    final extra = double.tryParse(_extraFee.text.replaceAll(',', '.').trim()) ?? 0;
    if (_title.text.trim().length < 3 || price == null || price <= 0) {
      showThemedSnackBar(context, 'Ürün adı ve fiyat gerekli.', type: FeedbackType.warning);
      return;
    }
    if (_images.length < ProductMarketplace.minImages) {
      showThemedSnackBar(context, 'En az ${ProductMarketplace.minImages} görsel ekleyin.',
          type: FeedbackType.warning);
      return;
    }
    final isUsed = _condition == 'used' && ProductMarketplace.typeInfo(_type).allowsUsed;
    UsedProductDetails? used;
    if (isUsed) {
      final usage = int.tryParse(_usageMonths.text.trim());
      final warranty = int.tryParse(_warrantyMonths.text.trim());
      if (usage == null || usage < 0) {
        showThemedSnackBar(context, 'Kullanım süresini ay olarak yazın (ör. 24).', type: FeedbackType.warning);
        return;
      }
      if (_defects.text.trim().length < 3) {
        showThemedSnackBar(context, 'Kusur beyanı gerekli (kusur yoksa "Kusur yok" yazın).',
            type: FeedbackType.warning);
        return;
      }
      if (warranty == null ||
          warranty < ProductMarketplace.minUsedWarrantyMonths ||
          warranty > ProductMarketplace.maxUsedWarrantyMonths) {
        showThemedSnackBar(
          context,
          '2. el üründe garanti en az ${ProductMarketplace.minUsedWarrantyMonths} ay olmalı.',
          type: FeedbackType.warning,
        );
        return;
      }
      used = UsedProductDetails(usageMonths: usage, defects: _defects.text.trim(), warrantyMonths: warranty);
    }
    setState(() => _busy = true);
    try {
      await ref.read(productMarketplaceServiceProvider).upsertListing({
        if (widget.listing != null) 'listingId': widget.listing!.id,
        'title': _title.text.trim(),
        'description': _description.text.trim(),
        'productType': _type,
        'subType': _subType,
        'dimensions': _dimensions.text.trim(),
        'images': _images,
        'productPrice': price,
        'extraInstallFee': extra,
        'inStock': _inStock,
        'condition': isUsed ? 'used' : 'new',
        if (used != null) 'usedDetails': used.toMap(),
      }, onBehalfOfUid: widget.onBehalfOfUid);
      if (!mounted) return;
      showThemedSnackBar(context, 'Ürün onaya gönderildi.', type: FeedbackType.success);
      Navigator.of(context).pop();
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Kaydedilemedi.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _selectType(String type) {
    _type = type;
    _subType = ProductMarketplace.typeInfo(type).subTypes.keys.first;
    if (!ProductMarketplace.typeInfo(type).allowsUsed) _condition = 'new';
  }

  List<Widget> _conditionSection(TextStyle style) {
    if (!ProductMarketplace.typeInfo(_type).allowsUsed) {
      return [mutedText('Bu kategoride yalnız sıfır ürün satılabilir.'), const SizedBox(height: 8)];
    }
    return [
      titleText('Ürün durumu'),
      const SizedBox(height: 8),
      SegmentedButton<String>(
        segments: const [
          ButtonSegment(value: 'new', label: Text('Sıfır')),
          ButtonSegment(value: 'used', label: Text('2. el')),
        ],
        selected: {_condition},
        onSelectionChanged: (v) => setState(() => _condition = v.first),
      ),
      if (_condition == 'used') ...[
        const SizedBox(height: 8),
        mutedText(
          '2. el ilanda görseller ürünün kendi gerçek fotoğrafları olmalı. '
          '"Yenilenmiş" ifadesini kullanmayın; ürün müşteriye "2. el" etiketiyle gösterilir.',
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _usageMonths,
          style: style,
          keyboardType: TextInputType.number,
          decoration: _dec('Kullanım süresi (ay)', helper: 'Ör. 2 yıl = 24'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _defects,
          style: style,
          maxLines: 2,
          maxLength: 500,
          decoration: _dec('Kusur beyanı', helper: 'Çizik, eksik parça vb. Kusur yoksa "Kusur yok" yazın'),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: _warrantyMonths,
          style: style,
          keyboardType: TextInputType.number,
          decoration: _dec(
            'Verdiğiniz garanti (ay)',
            helper: 'En az ${ProductMarketplace.minUsedWarrantyMonths} ay; arıza olursa ücretsiz onarım sizde',
          ),
        ),
      ],
      const SizedBox(height: 8),
    ];
  }

  InputDecoration _dec(String label, {String? helper}) =>
      InputDecoration(labelText: label, helperText: helper, border: const OutlineInputBorder());

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(color: AppTheme.textCream);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(title: widget.listing == null ? 'Ürün Ekle' : 'Ürünü Düzenle'),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _title, style: style, decoration: _dec('Ürün adı')),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            value: ProductMarketplace.typeInfo(_type).service,
            dropdownColor: AppTheme.surfaceOlive,
            style: style,
            decoration: _dec('Hizmet'),
            items: ProductMarketplace.services.entries
                .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                .toList(),
            onChanged: (v) => setState(() {
              if (v == null || v == ProductMarketplace.typeInfo(_type).service) return;
              _selectType(ProductMarketplace.typesForService(v).first);
            }),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            key: ValueKey('type_${ProductMarketplace.typeInfo(_type).service}'),
            value: _type,
            dropdownColor: AppTheme.surfaceOlive,
            style: style,
            decoration: _dec('Kategori'),
            items: ProductMarketplace.typesForService(ProductMarketplace.typeInfo(_type).service)
                .map((t) => DropdownMenuItem(value: t, child: Text(ProductMarketplace.typeLabel(t))))
                .toList(),
            onChanged: (v) => setState(() {
              if (v == null || v == _type) return;
              _selectType(v);
            }),
          ),
          if (ProductMarketplace.typeInfo(_type).regulatedNote case final note?) ...[
            const SizedBox(height: 6),
            mutedText(
              '$note Belgenizi Hesabım bölümünden gönderin; onaysız belgeyle '
              'ilan ve sipariş engellenebilir.',
            ),
          ],
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            key: ValueKey('subtype_$_type'),
            value: _subType,
            dropdownColor: AppTheme.surfaceOlive,
            style: style,
            decoration: _dec('Tür'),
            items: ProductMarketplace.typeInfo(_type)
                .subTypes
                .entries
                .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                .toList(),
            onChanged: (v) => setState(() => _subType = v ?? _subType),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _dimensions,
            style: style,
            decoration: _dec('Ölçü / özellik (ör. Ø60 cm, 16A, 2000 W)'),
          ),
          const SizedBox(height: 10),
          TextField(controller: _description, style: style, maxLines: 4, decoration: _dec('Açıklama')),
          const SizedBox(height: 10),
          TextField(
            controller: _price,
            style: style,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: _dec('Ürün fiyatınız (TL)', helper: 'Size ödenecek ürün tutarı'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _extraFee,
            style: style,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: _dec('Bu ürüne özel ek montaj ücreti (TL)',
                helper: 'Ağır/özel ürünler için; ilçe montaj ücretine eklenir'),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _inStock,
            onChanged: (v) => setState(() => _inStock = v),
            title: Text('Stokta', style: style),
          ),
          ..._conditionSection(style),
          const SizedBox(height: 8),
          titleText('Görseller (${_images.length}/${ProductMarketplace.maxImages}, en az ${ProductMarketplace.minImages})'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ..._images.map((url) => Stack(
                    children: [
                      SizedBox(width: 84, child: ProductImage(url: url, height: 84, radius: 8)),
                      Positioned(
                        right: 0,
                        top: 0,
                        child: InkWell(
                          onTap: () => setState(() => _images.remove(url)),
                          child: const CircleAvatar(radius: 11, child: Icon(Icons.close, size: 14)),
                        ),
                      ),
                    ],
                  )),
              if (_images.length < ProductMarketplace.maxImages)
                SizedBox(
                  width: 84,
                  height: 84,
                  child: OutlinedButton(
                    onPressed: _uploading ? null : _pickImages,
                    child: _uploading
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.add_a_photo_outlined),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
          mutedText('Kaydettiğinizde ürün Cleanza ekibinin onayına gider; onaylanınca yayına çıkar.'),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy || _uploading ? null : _save,
            child: _busy
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Text('Kaydet ve onaya gönder'),
          ),
        ],
      ),
    );
  }
}

/// Satıcının ilçe bazlı montaj ücreti (ustanın kendi tutarı). Boş = o ilçeye montaj yok.
class SellerInstallZonesScreen extends ConsumerStatefulWidget {
  const SellerInstallZonesScreen({super.key, this.onBehalfOfUid});

  /// CRM: ekip usta adına montaj ilçelerini giriyor.
  final String? onBehalfOfUid;

  @override
  ConsumerState<SellerInstallZonesScreen> createState() => _SellerInstallZonesScreenState();
}

class _SellerInstallZonesScreenState extends ConsumerState<SellerInstallZonesScreen> {
  final Map<String, TextEditingController> _controllers = {
    for (final d in izmirDistricts()) d: TextEditingController(),
  };
  final _bulk = TextEditingController();
  bool _loading = true;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final uid = widget.onBehalfOfUid ?? ref.read(currentUserModelProvider).valueOrNull?.uid;
    if (uid == null) {
      _loading = false;
      return;
    }
    ref.read(productMarketplaceServiceProvider).sellerZoneFees(uid).then((fees) {
      if (!mounted) return;
      setState(() {
        fees.forEach((d, fee) {
          if (fee > 0) _controllers[d]?.text = fee % 1 == 0 ? fee.toInt().toString() : '$fee';
        });
        _loading = false;
      });
    }).catchError((_) {
      if (mounted) setState(() => _loading = false);
    });
  }

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    _bulk.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final fees = <String, double>{};
    _controllers.forEach((d, c) {
      final v = double.tryParse(c.text.replaceAll(',', '.').trim());
      if (v != null && v > 0) fees[d] = v;
    });
    if (fees.isEmpty) {
      showThemedSnackBar(context, 'En az bir ilçeye montaj ücreti girin.', type: FeedbackType.warning);
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(productMarketplaceServiceProvider).setZones(fees, onBehalfOfUid: widget.onBehalfOfUid);
      if (mounted) showThemedSnackBar(context, 'Montaj ilçeleri kaydedildi.', type: FeedbackType.success);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Kaydedilemedi.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(color: AppTheme.textCream);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Montaj İlçelerim'),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                mutedText('Gittiğiniz her ilçe için montaj ücretinizi (size ödenecek tutar) yazın. '
                    'Boş bıraktığınız ilçelerde ürünleriniz "montaj yok" görünür.'),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _bulk,
                        style: style,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Tüm boş ilçelere uygula (TL)',
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      onPressed: () => setState(() {
                        for (final c in _controllers.values) {
                          if (c.text.trim().isEmpty) c.text = _bulk.text.trim();
                        }
                      }),
                      child: const Text('Uygula'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                ..._controllers.entries.map((e) => Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        children: [
                          Expanded(child: Text(e.key, style: style)),
                          SizedBox(
                            width: 120,
                            child: TextField(
                              controller: e.value,
                              style: style,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                isDense: true,
                                suffixText: 'TL',
                                hintText: 'Yok',
                                border: OutlineInputBorder(),
                              ),
                            ),
                          ),
                        ],
                      ),
                    )),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _busy ? null : _save,
                  child: const Text('Kaydet'),
                ),
              ],
            ),
    );
  }
}
