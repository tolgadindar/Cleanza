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

String _errorText(Object e, String fallback) {
  if (e is FirebaseFunctionsException) {
    // confirmJobOtp: müşteri teslimatı uygulamadan henüz onaylamadı.
    if ((e.message ?? '').startsWith('LEGAL_ACCEPTANCE_REQUIRED')) {
      return 'Müşterinin önce uygulamadaki sipariş ekranından "Teslimatı onayla"ya basması gerekiyor.';
    }
    return e.message ?? fallback;
  }
  return SafeUserError.messageFor(e);
}

/// Usta tarafı aşama etiketleri (müşteri metinlerinden ayrı).
String sellerStageLabel(ProductOrderStage s) => switch (s) {
      ProductOrderStage.awaitingPayment => 'Ödeme bekleniyor',
      ProductOrderStage.awaitingSeller => 'Onayınızı bekliyor',
      ProductOrderStage.accepted => 'Montaj planlandı',
      ProductOrderStage.installed => 'Müşteri onayı bekleniyor',
      ProductOrderStage.completed => 'Tamamlandı',
      ProductOrderStage.cancelled => 'İptal',
      ProductOrderStage.unknown => '—',
    };

/// Satıcı: ürün siparişleri. Yalnız ustanın kendi tutarı (ürün + montaj)
/// gösterilir — Cleanza hizmet bedeli / müşteri toplamı burada yok.
class SellerProductOrdersScreen extends ConsumerWidget {
  const SellerProductOrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = ref.watch(currentUserModelProvider).valueOrNull?.uid;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Ürün Siparişleri'),
      body: uid == null
          ? Center(child: mutedText('Giriş yapın.'))
          : StreamBuilder<List<ProductOrderView>>(
              stream: ref.read(productMarketplaceServiceProvider).watchSellerOrders(uid),
              builder: (context, snap) {
                if (snap.hasError) return Center(child: mutedText('Siparişler yüklenemedi.'));
                if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                // Ödenmemiş siparişler ustayı ilgilendirmez.
                final orders = snap.data!.where((o) => o.stage != ProductOrderStage.awaitingPayment).toList();
                if (orders.isEmpty) return Center(child: mutedText('Henüz sipariş yok.'));
                return ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: orders.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final o = orders[i];
                    return InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                        builder: (_) => SellerProductOrderDetailScreen(jobId: o.jobId),
                      )),
                      child: SectionCard(
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('${o.itemCount} ürün · ${o.district}',
                                      style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                                  const SizedBox(height: 4),
                                  Text('Size ödenecek: ${formatTry(o.providerAmount)}',
                                      style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700)),
                                  const SizedBox(height: 6),
                                  StageChip(label: sellerStageLabel(o.stage), stage: o.stage),
                                ],
                              ),
                            ),
                            Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
            ),
    );
  }
}

class SellerProductOrderDetailScreen extends ConsumerStatefulWidget {
  const SellerProductOrderDetailScreen({super.key, required this.jobId});
  final String jobId;

  @override
  ConsumerState<SellerProductOrderDetailScreen> createState() => _SellerProductOrderDetailState();
}

class _SellerProductOrderDetailState extends ConsumerState<SellerProductOrderDetailScreen> {
  late final _service = ref.read(productMarketplaceServiceProvider);
  late final Stream<ProductOrderView?> _stream = _service.watchOrder(widget.jobId);
  final _code = TextEditingController();
  Future<String?>? _address;
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) showThemedSnackBar(context, success, type: FeedbackType.success);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'İşlem yapılamadı.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Sipariş'),
      body: StreamBuilder<ProductOrderView?>(
        stream: _stream,
        builder: (context, snap) {
          if (snap.hasError) return Center(child: mutedText('Sipariş açılamadı.'));
          final o = snap.data;
          if (o == null) {
            return snap.connectionState == ConnectionState.waiting
                ? const Center(child: CircularProgressIndicator())
                : Center(child: mutedText('Sipariş bulunamadı.'));
          }
          final showAddress = o.isPaid &&
              (o.stage == ProductOrderStage.awaitingSeller ||
                  o.stage == ProductOrderStage.accepted ||
                  o.stage == ProductOrderStage.installed);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    StageChip(label: sellerStageLabel(o.stage), stage: o.stage),
                    const SizedBox(height: 8),
                    if (o.stage == ProductOrderStage.awaitingSeller && o.sellerDeadlineAt != null)
                      mutedText('Son onay: ${formatDateTimeTr(o.sellerDeadlineAt)} — onaylamazsanız sipariş iptal olur.'),
                    if ((o.preferredDate ?? '').isNotEmpty) mutedText('Müşterinin tercihi: ${o.preferredDate}'),
                    if (o.scheduledAt != null) mutedText('Montaj: ${formatDateTimeTr(o.scheduledAt)}'),
                    mutedText('İlçe: ${o.district}'),
                    if (showAddress)
                      FutureBuilder<String?>(
                        future: _address ??= _service.sellerVisibleAddress(o.jobId),
                        builder: (_, a) => a.data == null ? const SizedBox.shrink() : mutedText('Adres: ${a.data}'),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    titleText('Kalemler'),
                    const SizedBox(height: 8),
                    ...o.items.map((i) => Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text('${i.quantity} × ${i.title}${i.isUsed ? ' (2. el${i.warrantyMonths != null ? ', ${i.warrantyMonths} ay garanti' : ''})' : ''}', style: TextStyle(color: AppTheme.textCream)),
                              ),
                              Text(formatTry(i.lineProviderAmount), style: TextStyle(color: AppTheme.textCream)),
                            ],
                          ),
                        )),
                    const Divider(),
                    Text('Size ödenecek toplam: ${formatTry(o.providerAmount)}',
                        style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 16)),
                    mutedText('Montaj dahil. Tutar, müşteri onayından sonra hesabınıza aktarılır.'),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              ..._actions(o),
            ],
          );
        },
      ),
    );
  }

  List<Widget> _actions(ProductOrderView o) {
    switch (o.stage) {
      case ProductOrderStage.awaitingSeller:
        return [
          FilledButton(onPressed: _busy ? null : () => _accept(o), child: const Text('Onayla ve montaj tarihi seç')),
          const SizedBox(height: 8),
          TextButton(
            onPressed: _busy ? null : () => _reject(o),
            child: Text('Reddet', style: TextStyle(color: CleanzaColors.error)),
          ),
        ];
      case ProductOrderStage.accepted:
        return [
          mutedText('Montajı bitirince taktığınız ürünün fotoğrafını çekip yükleyin. '
              'Müşteriye onay kodu SMS ile gider.'),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: _busy ? null : () => _markInstalled(o),
            icon: const Icon(Icons.photo_camera_outlined),
            label: const Text('Montaj tamamlandı (fotoğraf yükle)'),
          ),
        ];
      case ProductOrderStage.installed:
        return [
          mutedText('Müşteriden onay kodunu alın ve girin. Müşteri 3 gün içinde sorun bildirmezse '
              'sipariş kendiliğinden tamamlanır.'),
          const SizedBox(height: 8),
          TextField(
            controller: _code,
            keyboardType: TextInputType.number,
            maxLength: 6,
            style: TextStyle(color: AppTheme.textCream),
            decoration: const InputDecoration(labelText: 'Onay kodu', border: OutlineInputBorder()),
          ),
          FilledButton(
            onPressed: _busy
                ? null
                : () {
                    final code = _code.text.trim();
                    if (code.length < 4) return;
                    _run(() => _service.confirmWithCode(o.jobId, code), 'Sipariş tamamlandı.');
                  },
            child: const Text('Kodu onayla'),
          ),
        ];
      default:
        return const [];
    }
  }

  Future<void> _accept(ProductOrderView o) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now.add(const Duration(days: 1)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 30)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: const TimeOfDay(hour: 10, minute: 0));
    if (time == null) return;
    final at = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    if (at.isBefore(now)) {
      if (mounted) showThemedSnackBar(context, 'Geçmiş bir saat seçilemez.', type: FeedbackType.warning);
      return;
    }
    await _run(() => _service.respond(o.jobId, accept: true, scheduledAt: at), 'Sipariş onaylandı.');
  }

  Future<void> _reject(ProductOrderView o) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Siparişi reddet'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(hintText: 'Neden? (müşteriye tam iade yapılır)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            child: const Text('Reddet'),
          ),
        ],
      ),
    );
    if (reason == null) return;
    await _run(
      () => _service.respond(o.jobId, accept: false, reason: reason.isEmpty ? null : reason),
      'Sipariş reddedildi.',
    );
  }

  Future<void> _markInstalled(ProductOrderView o) async {
    final uid = ref.read(currentUserModelProvider).valueOrNull?.uid;
    if (uid == null) return;
    final file = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, imageQuality: 85);
    if (file == null) return;
    await _run(() async {
      final url = await _service.uploadInstalledPhoto(uid: uid, jobId: o.jobId, file: file);
      await _service.markInstalled(o.jobId, url);
    }, 'Montaj kaydedildi. Müşteriye onay kodu gönderildi.');
  }
}
