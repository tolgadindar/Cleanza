import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../config/legal_company_config.dart';
import '../../../core/errors/safe_user_error.dart';
import '../../../core/maps/navigation_launcher.dart';
import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';
import '../widgets/seller_invoice_card.dart';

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
                final orders = ProductMarketplaceService.pendingFirst(
                    snap.data!.where((o) => o.stage != ProductOrderStage.awaitingPayment).toList());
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
                                  if (o.stage == ProductOrderStage.cancelled)
                                    mutedText('İptal edildi — ödeme yapılmaz')
                                  else
                                    Text('Size ödenecek: ${formatTry(o.providerAmount)}',
                                        style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700)),
                                  const SizedBox(height: 6),
                                  StageChip(label: sellerStageLabel(o.stage), stage: o.stage),
                                  if (o.stage == ProductOrderStage.awaitingSeller && o.sellerDeadlineAt != null) ...[
                                    const SizedBox(height: 6),
                                    Text('Son onay: ${formatDateTimeTr(o.sellerDeadlineAt)}',
                                        key: Key('seller_order_deadline_${o.jobId}'),
                                        style: TextStyle(color: CleanzaColors.error, fontWeight: FontWeight.w700)),
                                  ],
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
  Future<SellerOrderContact?>? _contact;
  bool _busy = false;

  /// Opens the phone's dialer. Where no dialer answers, the number is shown.
  Future<void> _dial(String number) async {
    var opened = false;
    try {
      opened = await launchUrl(Uri(scheme: 'tel', path: number));
    } catch (_) {
      opened = false;
    }
    if (!opened && mounted) showThemedSnackBar(context, 'Aranacak numara: $number', type: FeedbackType.warning);
  }

  /// Opens the route to the buyer in the chosen map application (the shared
  /// launcher). Where it cannot be opened, the seller is told why.
  Future<void> _navigate(String destination, {required bool yandex}) async {
    final result = yandex
        ? await NavigationLauncher.openYandex(address: destination)
        : await NavigationLauncher.openGoogleMaps(address: destination);
    if (!result.success && mounted) {
      showThemedSnackBar(context, result.userMessage ?? 'Navigasyon açılamadı.', type: FeedbackType.error);
    }
  }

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
          // Full address and phone open once the seller has accepted the order
          // (server + firestore.rules); before that only the district is shown.
          final showAddress = o.isPaid &&
              (o.stage == ProductOrderStage.accepted || o.stage == ProductOrderStage.installed);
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
                    if (o.stage == ProductOrderStage.awaitingSeller)
                      mutedText('Tam adres ve müşteri telefonu, siparişi onaylayınca açılır.'),
                    if (showAddress)
                      FutureBuilder<SellerOrderContact?>(
                        future: _contact ??= _service.sellerVisibleContact(o.jobId),
                        builder: (_, c) {
                          if (c.connectionState != ConnectionState.done) return const SizedBox.shrink();
                          final contact = c.data;
                          if (contact == null) {
                            return TextButton.icon(
                              key: const Key('seller_order_address_retry'),
                              onPressed: () => setState(() => _contact = null),
                              icon: const Icon(Icons.refresh),
                              label: const Text('Adres yüklenemedi. Tekrar dene'),
                            );
                          }
                          final phone = contact.phone;
                          final destination = ProductMarketplaceService.navigationDestination(
                            street: contact.street,
                            district: o.district,
                          );
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (contact.address != null) mutedText('Adres: ${contact.address}'),
                              if (destination != null) ...[
                                const SizedBox(height: 8),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    OutlinedButton.icon(
                                      key: const Key('seller_order_nav_google'),
                                      onPressed: () => _navigate(destination, yandex: false),
                                      icon: const Icon(Icons.map_outlined, size: 18),
                                      label: const Text('Google Haritalar'),
                                    ),
                                    OutlinedButton.icon(
                                      key: const Key('seller_order_nav_yandex'),
                                      onPressed: () => _navigate(destination, yandex: true),
                                      icon: const Icon(Icons.navigation_outlined, size: 18),
                                      label: const Text('Yandex Navigasyon'),
                                    ),
                                  ],
                                ),
                              ],
                              if (phone != null)
                                TextButton.icon(
                                  key: const Key('seller_order_call_buyer'),
                                  onPressed: () => _dial(phone),
                                  icon: const Icon(Icons.call),
                                  label: const Text('Müşteriyi ara'),
                                ),
                            ],
                          );
                        },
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
                    if (o.stage == ProductOrderStage.cancelled)
                      KeyedSubtree(
                        key: const Key('seller_order_cancelled_no_payout'),
                        child: mutedText('Sipariş iptal edildi. Bu sipariş için size ödeme yapılmaz.'),
                      )
                    else ...[
                      Text('Size ödenecek toplam: ${formatTry(o.providerAmount)}',
                          style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 16)),
                      mutedText('${o.isPickup ? 'Montajsız: müşteri ürünü adresinizden teslim alacak.' : 'Montaj dahil.'} Tutar, müşteri onayından sonra hesabınıza aktarılır.'),
                    ],
                    if (o.stage == ProductOrderStage.awaitingSeller ||
                        o.stage == ProductOrderStage.accepted ||
                        o.stage == ProductOrderStage.installed)
                      mutedText('Sipariş tamamlanınca faturasını siz kesersiniz (e-Arşiv); '
                          'fatura bilgileri bu ekranda açılır.'),
                  ],
                ),
              ),
              if (o.stage == ProductOrderStage.completed) ...[
                const SizedBox(height: 12),
                SellerInvoiceCard(jobId: o.jobId, uploaded: o.invoicePath != null),
              ],
              const SizedBox(height: 16),
              ..._actions(o),
            ],
          );
        },
      ),
    );
  }

  List<Widget> _actions(ProductOrderView o) {
    if (o.withdrawalNoticeAt case final noticeAt?) {
      return [
        SectionCard(
          key: const Key('seller_order_withdrawal_notice'),
          child: mutedText('Müşteri ${formatDateTimeTr(noticeAt)} tarihinde cayma bildirdi. '
              '${formatDateTimeTr(takeBackDay(noticeAt)).split(' ').first} gününe kadar müşteriyle gün '
              'kararlaştırıp ürünü ücretsiz ${o.isPickup ? '' : 'söküp '}geri alın. Müşteriden ücret istemeyin. '
              '${o.installationMode == 'separate' ? 'Montaj ücreti sizde kalır, ürün bedelini geri ödersiniz. Ürün ayıplı veya yanlışsa ya da montaj hatalıysa tutarın tamamını geri ödersiniz.' : 'Aktarılan tutarı satıcı şartlarına göre geri ödersiniz.'} Adresi ve telefonu göremiyorsanız bizi arayın.'),
        ),
        const SizedBox(height: 8),
        ..._supportCall(),
      ];
    }
    switch (o.stage) {
      case ProductOrderStage.awaitingSeller:
        return [
          FilledButton(onPressed: _busy ? null : () => _accept(o), child: Text('Onayla ve ${o.isPickup ? 'teslim' : 'montaj'} tarihi seç')),
          const SizedBox(height: 8),
          TextButton(
            onPressed: _busy ? null : () => _reject(o),
            child: Text('Reddet', style: TextStyle(color: CleanzaColors.error)),
          ),
        ];
      case ProductOrderStage.accepted:
        return [
          mutedText('${o.isPickup ? 'Müşteri ürünü teslim alınca ürünün' : 'Montajı bitirince taktığınız ürünün'} fotoğrafını çekip yükleyin. '
              'Müşteriye onay kodu SMS ile gider.'),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: _busy ? null : () => _markInstalled(o),
            icon: const Icon(Icons.photo_camera_outlined),
            label: Text('${o.isPickup ? 'Teslim edildi' : 'Montaj tamamlandı'} (fotoğraf yükle)'),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            key: const Key('seller_order_reschedule'),
            onPressed: _busy ? null : () => _reschedule(o),
            icon: const Icon(Icons.event_repeat),
            label: Text('${o.isPickup ? 'Teslim' : 'Montaj'} tarihini değiştir'),
          ),
          TextButton(
            key: const Key('seller_order_withdraw'),
            onPressed: _busy ? null : () => _withdraw(o),
            child: Text('Bu siparişi yapamayacağım', style: TextStyle(color: CleanzaColors.error)),
          ),
          ..._supportCall(),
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
                    if (code.length < 4) {
                      showThemedSnackBar(context, 'Onay kodunu eksiksiz girin.', type: FeedbackType.warning);
                      return;
                    }
                    _run(() => _service.confirmWithCode(o.jobId, code), 'Sipariş tamamlandı.');
                  },
            child: const Text('Kodu onayla'),
          ),
          ..._supportCall(),
        ];
      default:
        return const [];
    }
  }

  /// Whatever the buttons above do not solve: the seller reaches Cleanza by phone.
  List<Widget> _supportCall() => [
        const SizedBox(height: 16),
        mutedText('Müşteriye ulaşamıyorsanız ya da bir sorun varsa bizi arayın: '
            '${LegalCompanyConfig.supportPhoneDisplay}'),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('seller_order_call_support'),
          onPressed: () => _dial(LegalCompanyConfig.supportPhoneNormalized),
          icon: const Icon(Icons.support_agent),
          label: const Text("Cleanza'yı ara"),
        ),
      ];

  Future<void> _accept(ProductOrderView o) async {
    final now = DateTime.now();
    final requested = o.requestedSlot;
    final recommended = requested != null && requested.startAt.isAfter(now) ? requested : null;
    if (recommended != null) {
      final useRecommended = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Montaj zamanı'),
          content: Text('Müşterinin seçtiği zaman (önerilen):\n${recommended.label}\n\n'
              'Başka bir zaman seçerseniz müşteriye SMS ile bildirilir.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Başka zaman seç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Önerilen zamanı onayla')),
          ],
        ),
      );
      if (useRecommended == null || !mounted) return;
      if (useRecommended) {
        await _run(
          () => _service.respond(o.jobId, accept: true, scheduledAt: recommended.startAt),
          'Sipariş onaylandı.',
        );
        return;
      }
    }
    final at = await _pickInstallTime(o, recommended?.startAt);
    if (at == null) return;
    await _run(() => _service.respond(o.jobId, accept: true, scheduledAt: at), 'Sipariş onaylandı.');
  }

  /// Date then time, not in the past and at most 30 days after the order.
  /// Null: cancelled or refused.
  Future<DateTime?> _pickInstallTime(ProductOrderView o, DateTime? suggested) async {
    final now = DateTime.now();
    final lastDay = lastInstallDay(o.createdAt ?? now);
    if (lastDay.isBefore(DateUtils.dateOnly(now))) {
      showThemedSnackBar(
        context,
        'Sipariş tarihinden bu yana 30 gün geçti, yeni tarih seçilemiyor. Bizi arayın: '
        '${LegalCompanyConfig.supportPhoneDisplay}',
        type: FeedbackType.warning,
      );
      return null;
    }
    final start = suggested != null && suggested.isAfter(now) ? suggested : null;
    final initial = start ?? now.add(const Duration(days: 1));
    final date = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(lastDay) ? lastDay : initial,
      firstDate: now,
      lastDate: lastDay,
    );
    if (date == null || !mounted) return null;
    final time = await showTimePicker(
      context: context,
      initialTime: start == null ? const TimeOfDay(hour: 10, minute: 0) : TimeOfDay.fromDateTime(start),
    );
    if (time == null) return null;
    final at = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    if (at.isBefore(DateTime.now())) {
      if (mounted) showThemedSnackBar(context, 'Geçmiş bir saat seçilemez.', type: FeedbackType.warning);
      return null;
    }
    return at;
  }

  Future<void> _reschedule(ProductOrderView o) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Montaj tarihini değiştir'),
        content: const Text('Yeni tarih müşteriye SMS ile bildirilir. '
            'Tarihi en fazla 2 kez değiştirebilirsiniz; önce müşteriyle konuşmanızı öneririz.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Yeni tarih seç')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final at = await _pickInstallTime(o, o.scheduledAt);
    if (at == null) return;
    await _run(() => _service.reschedule(o.jobId, at), 'Montaj tarihi değişti. Müşteriye bildirildi.');
  }

  Future<void> _withdraw(ProductOrderView o) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Bu siparişi yapamayacağım'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Sipariş iptal edilir, müşteriye tam iade yapılır ve bu sipariş için size ödeme yapılmaz. '
                'Yalnızca tarih uymuyorsa bunun yerine montaj tarihini değiştirebilirsiniz.'),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              maxLength: 300,
              decoration: const InputDecoration(hintText: 'Neden yapamıyorsunuz?'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            child: const Text('Siparişi bırak'),
          ),
        ],
      ),
    );
    if (reason == null || !mounted) return;
    if (reason.length < 5) {
      showThemedSnackBar(context, 'Neden yapamadığınızı kısaca yazın.', type: FeedbackType.warning);
      return;
    }
    await _run(() => _service.withdraw(o.jobId, reason), 'Sipariş bırakıldı. Müşteriye tam iade yapılır.');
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
    XFile? file;
    try {
      file = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, imageQuality: 85);
    } catch (_) {
      // Camera permission refused: the button used to do nothing at all.
      if (mounted) {
        showThemedSnackBar(context, 'Kamera açılamadı. Kamera iznini verip tekrar deneyin.', type: FeedbackType.error);
      }
      return;
    }
    if (file == null) return;
    final photo = file;
    await _run(() async {
      final url = await _service.uploadInstalledPhoto(uid: uid, jobId: o.jobId, file: photo);
      await _service.markInstalled(o.jobId, url);
    }, 'Montaj kaydedildi. Müşteriye onay kodu gönderildi.');
  }
}
