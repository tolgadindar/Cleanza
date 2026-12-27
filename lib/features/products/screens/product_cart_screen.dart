import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:uuid/uuid.dart';

import '../../../core/errors/safe_user_error.dart';
import '../../../core/routing/app_routes.dart';
import '../../../core/theme/app_theme.dart';
import '../../../screens/payment_pending_screen.dart';
import '../../../utils/feedback_utils.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';

/// Ürün bölümü olan koşullar sayfası uygulama sitesinde; cleanza.com.tr'deki
/// sayfada bu bölüm yok.
const _distanceSalesUrl = 'https://cleanza-app-35ca2.web.app/mesafeli-satis';

/// Tek satıcılı sepet: adetler, ilçe, sunucu fiyatı (çoklu ürün indirimi),
/// adres + tercih edilen montaj günü → sipariş → mevcut ödeme ekranı.
class ProductCartScreen extends ConsumerStatefulWidget {
  const ProductCartScreen({super.key, this.embedded = false});

  /// Müşteri alt menüsündeki "Sepet" sekmesi: başlık kabuğun kendisinde.
  final bool embedded;

  @override
  ConsumerState<ProductCartScreen> createState() => _ProductCartScreenState();
}

class _ProductCartScreenState extends ConsumerState<ProductCartScreen> {
  final _address = TextEditingController();
  final _note = TextEditingController();
  final _preferred = TextEditingController();
  // Aynı sepet için tekrar basışta aynı sipariş (sunucu idempotent).
  String _orderId = const Uuid().v4().replaceAll('-', '');
  Map<String, dynamic>? _quote;
  String? _quoteError;
  bool _quoting = false;
  bool _submitting = false;
  bool _termsAccepted = false;

  /// 'separate' or 'none'; never chosen for the buyer (null = not chosen yet).
  String? _installChoice;
  bool _installAccepted = false;
  String _quotedKey = '';
  Timer? _debounce;
  String? _uid;

  @override
  void dispose() {
    _debounce?.cancel();
    _address.dispose();
    _note.dispose();
    _preferred.dispose();
    super.dispose();
  }

  String _cartKey(ProductCart cart) =>
      '$_uid|${cart.sellerId}|${cart.district}|${cart.quantities.entries.map((e) => '${e.key}:${e.value}').join(',')}';

  void _scheduleQuote(ProductCart cart) {
    final key = _cartKey(cart);
    if (key == _quotedKey) return;
    _quotedKey = key;
    _orderId = const Uuid().v4().replaceAll('-', '');
    _installAccepted = false;
    _debounce?.cancel();
    if (cart.isEmpty || cart.district == null || _uid == null) {
      _quote = null;
      _quoteError = null;
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 350), () async {
      setState(() => _quoting = true);
      try {
        final q = await ref.read(productMarketplaceServiceProvider).quote(
              sellerId: cart.sellerId!,
              items: cart.payloadItems,
              district: cart.district!,
            );
        if (!mounted || key != _quotedKey) return;
        setState(() {
          _quote = q;
          _quoteError = null;
        });
      } catch (e) {
        if (!mounted || key != _quotedKey) return;
        setState(() {
          _quote = null;
          _quoteError = e is FirebaseFunctionsException ? (e.message ?? 'Fiyat alınamadı.') : SafeUserError.messageFor(e);
        });
      } finally {
        if (mounted) setState(() => _quoting = false);
      }
    });
  }

  /// Installation sold on its own (server: `quoteProductOrder.installation`);
  /// null while the basket has one price with the installation in it.
  Map<dynamic, dynamic>? get _installation => switch (_quote?['installation']) {
        final Map<dynamic, dynamic> m => m,
        _ => null,
      };

  bool get _pickup => _installation != null && _installChoice == 'none';

  double? get _payable =>
      ((_pickup ? _installation!['productTotal'] : _quote?['customerTotal']) as num?)?.toDouble();

  void _chooseInstallation(String value) => setState(() {
        _installChoice = value;
        _installAccepted = false;
        _termsAccepted = false;
        // Another choice is another order.
        _orderId = const Uuid().v4().replaceAll('-', '');
      });

  Widget _installationOption(String value, String title, String note) {
    final selected = _installChoice == value;
    return Material(
      type: MaterialType.transparency,
      child: ListTile(
        key: Key('product_cart_install_$value'),
        contentPadding: EdgeInsets.zero,
        selected: selected,
        onTap: () => _chooseInstallation(value),
        leading: Icon(selected ? Icons.radio_button_checked : Icons.radio_button_off, color: AppTheme.accentMustard),
        title: Text(title, style: TextStyle(color: AppTheme.textCream)),
        subtitle: mutedText(note),
      ),
    );
  }

  Widget _installationCard(Map<dynamic, dynamic> installation, Object? sellerAddress) {
    final price = formatTry((installation['installTotal'] as num).toDouble());
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('Montaj hizmeti'),
          mutedText('Montaj isteğe bağlıdır ve ürün fiyatından ayrıdır. Birini seçin.'),
          _installationOption('separate', 'Montaj istiyorum: +$price', 'Usta ürünü getirir ve takar.'),
          _installationOption('none', 'Montaj istemiyorum', '${installation['pickup']} Adres: ${sellerAddress ?? '—'}'),
          if (_installChoice == 'separate') ...[
            Material(
              type: MaterialType.transparency,
              child: CheckboxListTile(
                key: const Key('product_cart_install_consent'),
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                value: _installAccepted,
                onChanged: (v) => setState(() => _installAccepted = v ?? false),
                title: Text('${installation['consent']}', style: TextStyle(color: AppTheme.textCream)),
              ),
            ),
            mutedText('${installation['defect']}'),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(productCartProvider);
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    _uid = user?.uid;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _scheduleQuote(cart);
    });

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: widget.embedded ? null : const CleanzaWorkspaceAppBar(title: 'Sepetim'),
      body: cart.isEmpty
          ? Center(child: mutedText('Sepetiniz boş.'))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                mutedText('Satıcı: ${cart.sellerName ?? '—'}'),
                const SizedBox(height: 8),
                ...cart.quantities.entries.map((e) {
                  final l = cart.listings[e.key];
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SectionCard(
                      padding: const EdgeInsets.all(8),
                      child: Row(
                        children: [
                          SizedBox(width: 64, child: ProductImage(url: l?.images.firstOrNull, height: 64, radius: 8)),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(l?.title ?? e.key,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(color: AppTheme.textCream)),
                          ),
                          IconButton(
                            onPressed: () => cart.setQuantity(e.key, e.value - 1),
                            icon: Icon(Icons.remove_circle_outline, color: AppTheme.accentMustard),
                          ),
                          Text('${e.value}', style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w800)),
                          IconButton(
                            onPressed: e.value >= ProductMarketplace.maxQuantity
                                ? null
                                : () => cart.setQuantity(e.key, e.value + 1),
                            icon: Icon(Icons.add_circle_outline, color: AppTheme.accentMustard),
                          ),
                        ],
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 8),
                DistrictPicker(value: cart.district, onChanged: cart.setDistrict),
                const SizedBox(height: 12),
                _totalCard(cart, user == null),
                if (_quote?['seller'] case final Map<dynamic, dynamic> seller) ...[
                  const SizedBox(height: 12),
                  _sellerCard(seller),
                ],
                const SizedBox(height: 16),
                if (user != null) ...[
                  if (_installation case final installation?) ...[
                    _installationCard(installation, (_quote?['seller'] as Map?)?['address']),
                    const SizedBox(height: 16),
                  ],
                  titleText(_pickup ? 'Fatura adresi' : 'Montaj adresi'),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _address,
                    maxLines: 2,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(
                      labelText: 'Açık adres (mahalle, sokak, bina, daire)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _note,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(
                      labelText: 'Adres tarifi (isteğe bağlı)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _preferred,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: InputDecoration(
                      labelText: 'Tercih ettiğiniz ${_pickup ? 'teslim alma' : 'montaj'} günü/saati (ör. Cumartesi öğleden sonra)',
                      border: const OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  mutedText('Tam adresiniz yalnız ödemeden sonra ve yalnız satıcıya gösterilir. '
                      'Satıcı 24 saat içinde onaylamazsa ödemenizin tamamı iade edilir.'),
                  const SizedBox(height: 8),
                  mutedText(_installation == null
                      ? 'Montajdan sonra 14 gün içinde gerekçesiz cayabilirsiniz; ödediğiniz tutarın tamamı '
                          'iade edilir, ürünü satıcı adresinizden alır.'
                      : _pickup
                          ? 'Ürünü teslim aldıktan sonra 14 gün içinde gerekçesiz cayabilirsiniz; ödediğiniz tutarın '
                              'tamamı iade edilir, ürünü satıcı adresinizden alır.'
                          : 'Ürünü teslim aldıktan sonra 14 gün içinde gerekçesiz cayabilirsiniz; ürünü satıcı '
                              'adresinizden alır. Montaj yapıldıysa ustanın montaj ücreti geri ödenmez.'),
                  CheckboxListTile(
                    key: const Key('product_cart_terms_checkbox'),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    value: _termsAccepted,
                    onChanged: (v) => setState(() => _termsAccepted = v ?? false),
                    title: Text('Ön bilgilendirme formunu ve mesafeli satış koşullarını okudum, kabul ediyorum.',
                        style: TextStyle(color: AppTheme.textCream)),
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton(
                      onPressed: () => launchUrl(
                        Uri.parse(_distanceSalesUrl),
                        mode: LaunchMode.externalApplication,
                      ),
                      child: const Text('Koşulları aç'),
                    ),
                  ),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: _quote == null || _submitting || _quoting ? null : () => _submit(cart),
                    child: _submitting
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Text('Siparişi oluştur ve öde'),
                  ),
                ] else
                  FilledButton(
                    onPressed: () => Navigator.of(context).pushNamed(AppRoutes.loginRoute),
                    child: const Text('Sipariş için giriş yapın'),
                  ),
              ],
            ),
    );
  }

  Widget _totalCard(ProductCart cart, bool signedOut) {
    final q = _quote;
    final discount = (q?['multiItemDiscount'] as num?)?.toDouble() ?? 0;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (cart.district == null)
            mutedText('Fiyat için ilçenizi seçin.')
          else if (signedOut)
            mutedText('Kesin fiyat giriş yaptıktan sonra hesaplanır.')
          else if (_quoting && q == null)
            const Center(child: CircularProgressIndicator())
          else if (_quoteError != null)
            Text(_quoteError!, style: TextStyle(color: CleanzaColors.error))
          else if (q != null) ...[
            Text(
                '${q['itemCount']} ürün · ${_installation == null ? 'montaj dahil' : _pickup ? 'montajsız' : 'ürün '
                    '${formatTry((_installation!['productTotal'] as num).toDouble())} + isteğe bağlı montaj '
                    '${formatTry((_installation!['installTotal'] as num).toDouble())}'}',
                style: TextStyle(color: AppTheme.secondaryGrey)),
            const SizedBox(height: 4),
            Text(formatTry(_payable ?? 0),
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 26, fontWeight: FontWeight.w900)),
            if (discount > 0 && !_pickup)
              Text('Çoklu ürün indirimi: ${formatTry(discount)}',
                  style: TextStyle(color: CleanzaColors.success, fontWeight: FontWeight.w700)),
          ],
        ],
      ),
    );
  }

  /// Who the buyer is buying from, required before payment (server: `buyerFacingSeller`).
  Widget _sellerCard(Map<dynamic, dynamic> seller) {
    const rows = {'title': 'Satıcı', 'taxNumber': 'Vergi no', 'address': 'Adres', 'phone': 'Telefon'};
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final row in rows.entries)
            if ('${seller[row.key] ?? ''}'.isNotEmpty) mutedText('${row.value}: ${seller[row.key]}'),
        ],
      ),
    );
  }

  Future<void> _submit(ProductCart cart) async {
    final address = _address.text.trim();
    if (address.length < 10) {
      showThemedSnackBar(context, 'Lütfen açık adresinizi yazın.', type: FeedbackType.warning);
      return;
    }
    final installation = _installation;
    if (installation != null && _installChoice == null) {
      showThemedSnackBar(context, 'Montaj isteyip istemediğinizi seçin.', type: FeedbackType.warning);
      return;
    }
    if (installation != null && _installChoice == 'separate' && !_installAccepted) {
      showThemedSnackBar(context, 'Montaj hizmeti için onay kutusunu işaretleyin.', type: FeedbackType.warning);
      return;
    }
    if (!_termsAccepted) {
      showThemedSnackBar(context, 'Sipariş için ön bilgilendirme formunu ve koşulları onaylayın.',
          type: FeedbackType.warning);
      return;
    }
    setState(() => _submitting = true);
    try {
      final result = await ref.read(productMarketplaceServiceProvider).createOrder(
            orderId: _orderId,
            sellerId: cart.sellerId!,
            items: cart.payloadItems,
            district: cart.district!,
            addressLine: address,
            addressNote: _note.text.trim(),
            preferredDate: _preferred.text.trim(),
            installation: installation == null ? null : _installChoice,
            installationConsent:
                installation != null && _installChoice == 'separate' ? '${installation['consentVersion']}' : null,
            expectedTotal: installation == null ? null : _payable,
          );
      final jobId = '${result['jobId']}';
      final total = _payable;
      final sellerId = cart.sellerId;
      cart.clear();
      if (!mounted) return;
      final payment = MaterialPageRoute<void>(
        builder: (_) => PaymentPendingScreen(
          jobId: jobId,
          acceptedOfferId: '${result['offerId']}',
          acceptedProviderId: sellerId,
          customerTotal: total,
        ),
      );
      // As a tab the current route is the whole shell, so it must not be replaced.
      if (widget.embedded) {
        await Navigator.of(context).push(payment);
      } else {
        await Navigator.of(context).pushReplacement(payment);
      }
    } catch (e) {
      if (!mounted) return;
      showThemedSnackBar(
        context,
        e is FirebaseFunctionsException ? (e.message ?? 'Sipariş oluşturulamadı.') : SafeUserError.messageFor(e),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }
}
