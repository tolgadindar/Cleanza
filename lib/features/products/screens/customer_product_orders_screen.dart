import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../config/legal_company_config.dart';
import '../../../core/errors/safe_user_error.dart';
import '../../../core/legal/legal_acceptance_matrix.dart';
import '../../../core/legal/legal_prerequisite_gate.dart';
import '../../../core/payment/mock_payment_completion_policy.dart';
import '../../../core/theme/app_theme.dart';
import '../../../screens/payment_pending_screen.dart';
import '../../../utils/feedback_utils.dart';
import '../../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import '../widgets/product_ui.dart';
import 'product_catalog_screen.dart';

String _errorText(Object e, String fallback) =>
    e is FirebaseFunctionsException ? (e.message ?? fallback) : SafeUserError.messageFor(e);

/// Müşteri: "Ürün siparişlerim". Yalnız müşteri toplamı gösterilir
/// (`productOrderPrivate/{jobId}/customer/summary`); usta tutarı bu ekranlarda hiç yer almaz.
class MyProductOrdersScreen extends ConsumerWidget {
  const MyProductOrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = ref.watch(currentUserModelProvider).valueOrNull?.uid;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Ürün Siparişlerim'),
      body: uid == null
          ? Center(child: mutedText('Siparişlerinizi görmek için giriş yapın.'))
          : StreamBuilder<List<ProductOrderView>>(
              stream: ref.read(productMarketplaceServiceProvider).watchCustomerOrders(uid),
              builder: (context, snap) {
                if (snap.hasError) return Center(child: mutedText('Siparişler yüklenemedi.'));
                if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                final orders = snap.data!;
                if (orders.isEmpty) {
                  return Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        mutedText('Henüz ürün siparişiniz yok.'),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: () => Navigator.of(context).push(
                            MaterialPageRoute<void>(builder: (_) => const ProductCatalogScreen()),
                          ),
                          child: const Text('Montaj dahil ürünlere göz at'),
                        ),
                      ],
                    ),
                  );
                }
                return ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: orders.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final o = orders[i];
                    return InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                        builder: (_) => CustomerProductOrderDetailScreen(jobId: o.jobId),
                      )),
                      child: SectionCard(
                        child: Row(
                          children: [
                            SizedBox(
                              width: 56,
                              child: ProductImage(
                                url: o.items.isEmpty ? null : o.items.first.imageUrl,
                                height: 56,
                                radius: 8,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(o.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                                  const SizedBox(height: 4),
                                  Text('${o.itemCount} ürün · ${o.district} · ${formatDateTimeTr(o.createdAt)}',
                                      style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12)),
                                  const SizedBox(height: 6),
                                  StageChip(label: o.stage.customerLabel, stage: o.stage),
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

class CustomerProductOrderDetailScreen extends ConsumerStatefulWidget {
  const CustomerProductOrderDetailScreen({super.key, required this.jobId});
  final String jobId;

  @override
  ConsumerState<CustomerProductOrderDetailScreen> createState() => _CustomerProductOrderDetailState();
}

class _CustomerProductOrderDetailState extends ConsumerState<CustomerProductOrderDetailScreen> {
  late final _service = ref.read(productMarketplaceServiceProvider);
  late final Stream<ProductOrderView?> _stream = _service.watchOrder(widget.jobId);
  late final Future<double?> _total = _service.customerTotal(widget.jobId);
  bool _busy = false;
  bool _reviewSent = false;
  bool _deliveryAccepted = false;

  @override
  void initState() {
    super.initState();
    // Sayfa yenilense de yorumlanmış siparişte "Değerlendir" tekrar çıkmasın.
    _service.hasReview(widget.jobId).then((exists) {
      if (exists && mounted) setState(() => _reviewSent = true);
    }).catchError((_) {});
  }

  /// Usta onay kodunu girdiğinde sunucu (confirmJobOtp) müşterinin bu sipariş
  /// için OTP/teslim belgelerini kabul etmiş olmasını şart koşar
  /// (customer_final_delivery). Ürün akışında bu kabul burada alınır.
  Future<void> _acceptDelivery(ProductOrderView o) async {
    setState(() => _busy = true);
    try {
      final total = await _total;
      if (!mounted) return;
      final outcome = await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: LegalProtectedAction.customerFinalDelivery,
        personaRole: 'customer',
        workspace: 'customer',
        scope: {'jobId': o.jobId},
        testRunId: o.raw['testRunId']?.toString(),
        placeholderData: {
          'customer.fullName': ref.read(currentUserModelProvider).value?.legalFullName ?? 'Müşteri',
          'workPackage.title': o.title,
          // otp_acceptance_record + final_delivery_record şablonlarının zorunlu alanları.
          'project.projectId': o.jobId,
          'otpTransactionId': 'otp_${o.jobId}',
          'offer.customerTotal': total == null ? '' : formatTry(total),
        },
      );
      if (!mounted) return;
      if (outcome == LegalGateOutcome.justAccepted || outcome == LegalGateOutcome.alreadySatisfied) {
        setState(() => _deliveryAccepted = true);
        showThemedSnackBar(context, 'Teslimat onaylandı. Onay kodunu ustaya verebilirsiniz.',
            type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Onay kaydedilemedi.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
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
      appBar: const CleanzaWorkspaceAppBar(title: 'Sipariş Detayı'),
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
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    StageChip(label: o.stage.customerLabel, stage: o.stage),
                    const SizedBox(height: 10),
                    ..._stageInfo(o),
                    if (_installedPhotoUrl(o) != null &&
                        (o.stage == ProductOrderStage.installed || o.stage == ProductOrderStage.completed)) ...[
                      const SizedBox(height: 12),
                      mutedText(o.isPickup ? 'Teslim fotoğrafı' : 'Montaj fotoğrafı'),
                      const SizedBox(height: 6),
                      ProductImage(url: _installedPhotoUrl(o), height: 220, radius: 12),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 12),
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    titleText('Ürünler'),
                    const SizedBox(height: 8),
                    ...o.items.map((i) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Row(
                            children: [
                              SizedBox(width: 48, child: ProductImage(url: i.imageUrl, height: 48, radius: 8)),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text('${i.quantity} × ${i.title}${i.isUsed ? ' (2. el${i.warrantyMonths != null ? ', ${i.warrantyMonths} ay garanti' : ''})' : ''}',
                                    style: TextStyle(color: AppTheme.textCream)),
                              ),
                            ],
                          ),
                        )),
                    const Divider(),
                    FutureBuilder<double?>(
                      future: _total,
                      builder: (_, t) => Text(
                        t.data == null ? 'Toplam: —' : 'Toplam (${o.isPickup ? 'montajsız' : o.installationMode == 'separate' ? 'ürün + montaj' : 'montaj dahil'}): ${formatTry(t.data!)}',
                        style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 16),
                      ),
                    ),
                    const SizedBox(height: 4),
                    mutedText('${o.isPickup ? 'İlçe' : 'Montaj ilçesi'}: ${o.district}'),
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

  /// Satıcının "Takıldı" derken yüklediği fotoğraf (markProductInstalled →
  /// workflow.afterMedia, etiket `installed_product`; storage kuralı müşteriye açık).
  String? _installedPhotoUrl(ProductOrderView o) {
    final workflow = o.raw['workflow'];
    if (workflow is! Map) return null;
    final media = workflow['afterMedia'];
    if (media is! List) return null;
    for (final m in media.reversed) {
      if (m is Map && m['label'] == 'installed_product') {
        final url = '${m['url'] ?? ''}'.trim();
        if (url.isNotEmpty) return url;
      }
    }
    return null;
  }

  /// What comes back after a change of mind (server: `withdrawalSettlement`).
  String _refundText(ProductOrderView o) => o.installationMode == 'separate'
      ? 'Onayladığınız montaj ücreti dışındaki ödemeniz,'
      : 'Ödemenizin tamamı,';

  List<Widget> _stageInfo(ProductOrderView o) {
    if (o.withdrawalNoticeAt case final noticeAt?) {
      return [
        mutedText('Cayma bildiriminiz ${formatDateTimeTr(noticeAt)} tarihinde alındı. Satıcı ürünü en geç '
            '${formatDateTimeTr(takeBackDay(noticeAt)).split(' ').first} gününe kadar sizinle kararlaştırdığı günde '
            'ücretsiz ${o.isPickup ? '' : 'söküp '}alır. ${_refundText(o)} ürün teslim edildikten sonra en geç 14 gün içinde iade edilir.'),
      ];
    }
    switch (o.stage) {
      case ProductOrderStage.awaitingPayment:
        return [mutedText('Siparişiniz ödeme bekliyor. Ödeme yapılmazsa kısa süre sonra kendiliğinden iptal olur.')];
      case ProductOrderStage.awaitingSeller:
        return [
          mutedText('Ödemeniz Cleanza güvencesinde. Satıcının onayı bekleniyor.'),
          if (o.sellerDeadlineAt != null)
            mutedText('Son onay zamanı: ${formatDateTimeTr(o.sellerDeadlineAt)} — onaylanmazsa ödemenizin tamamı iade edilir.'),
        ];
      case ProductOrderStage.accepted:
        return [mutedText('${o.isPickup ? 'Teslim alma' : 'Montaj'} tarihi: ${formatDateTimeTr(o.scheduledAt)}')];
      case ProductOrderStage.installed:
        return [
          mutedText('${o.isPickup ? 'Satıcı ürünü teslim etti.' : 'Satıcı montajı tamamladı.'} Her şey yolundaysa önce "Teslimatı onayla"ya basın, '
              'sonra telefonunuza SMS ile gelen onay kodunu ustaya verin. 3 gün içinde sorun '
              'bildirmezseniz sipariş kendiliğinden tamamlanır.'),
          if (o.isTestData)
            mutedText('Test onay kodu: ${MockPaymentCompletionPolicy.testOtpCode}'),
        ];
      case ProductOrderStage.completed:
        return [mutedText('Sipariş tamamlandı. Teşekkür ederiz!')];
      case ProductOrderStage.cancelled:
        return [
          mutedText('Sipariş iptal edildi.${o.isPaid ? ' Ödemenizin tamamı iade edilir.' : ''}'),
          if ((o.cancelReason ?? '').isNotEmpty) mutedText('Neden: ${o.cancelReason}'),
        ];
      case ProductOrderStage.unknown:
        return [mutedText('Durum güncelleniyor…')];
    }
  }

  List<Widget> _actions(ProductOrderView o) {
    final widgets = <Widget>[];
    if (o.stage == ProductOrderStage.awaitingPayment) {
      widgets.add(FilledButton(
        onPressed: _busy
            ? null
            : () async {
                final total = await _total;
                if (!mounted) return;
                await Navigator.of(context).push(MaterialPageRoute<void>(
                  builder: (_) => PaymentPendingScreen(
                    jobId: o.jobId,
                    acceptedOfferId: 'product_${o.jobId}',
                    acceptedProviderId: o.sellerId,
                    customerTotal: total,
                  ),
                ));
              },
        child: const Text('Ödemeye geç'),
      ));
    }
    final withdrawn = o.withdrawalNoticeAt != null;
    if (o.stage == ProductOrderStage.installed && !_deliveryAccepted && !withdrawn) {
      widgets.add(FilledButton(
        onPressed: _busy ? null : () => _acceptDelivery(o),
        child: const Text('Teslimatı onayla'),
      ));
      widgets.add(const SizedBox(height: 8));
    }
    if (o.stage == ProductOrderStage.installed && !withdrawn) {
      widgets.add(OutlinedButton(
        onPressed: _busy ? null : () => _run(() => _service.resendOtp(o.jobId), 'Onay kodu tekrar gönderildi.'),
        child: const Text('Onay kodunu tekrar gönder'),
      ));
      widgets.add(const SizedBox(height: 8));
    }
    if (o.stage == ProductOrderStage.accepted || o.stage == ProductOrderStage.installed) {
      widgets.add(OutlinedButton.icon(
        onPressed: _busy ? null : () => _reportIssue(o),
        icon: const Icon(Icons.report_problem_outlined),
        label: const Text('Sorun bildir'),
      ));
      widgets.add(const SizedBox(height: 8));
    }
    if (o.canDeclareWithdrawal(DateTime.now())) {
      widgets.add(OutlinedButton.icon(
        key: const Key('customer_order_withdrawal'),
        onPressed: _busy ? null : () => _declareWithdrawal(o),
        icon: const Icon(Icons.assignment_return_outlined),
        label: const Text('Cayma bildir'),
      ));
      widgets.add(const SizedBox(height: 8));
    }
    if (o.stage.customerCanCancel) {
      widgets.add(TextButton(
        onPressed: _busy ? null : () => _cancel(o),
        child: Text('Siparişi iptal et', style: TextStyle(color: CleanzaColors.error)),
      ));
    }
    final invoicePath = o.invoicePath;
    if (invoicePath != null) {
      widgets.add(OutlinedButton.icon(
        onPressed: _busy ? null : () => _openInvoice(invoicePath),
        icon: const Icon(Icons.receipt_outlined),
        label: const Text('Faturayı görüntüle'),
      ));
      widgets.add(const SizedBox(height: 8));
    }
    if (o.stage == ProductOrderStage.completed && !_reviewSent) {
      widgets.add(FilledButton.icon(
        onPressed: _busy ? null : () => _review(o),
        icon: const Icon(Icons.star_outline),
        label: const Text('Değerlendir'),
      ));
    }
    return widgets;
  }

  Future<void> _declareWithdrawal(ProductOrderView o) async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cayma bildir'),
        content: SingleChildScrollView(
          child: Text('Bu siparişten caydığınızı bildireceksiniz. Gerekçe yazmanız gerekmez.\n\n'
              'Satıcı 14 gün içinde sizinle kararlaştırdığı günde ürünü adresinizden ücretsiz ${o.isPickup ? '' : 'söküp '}alır. '
              '${_refundText(o)} ürün satıcıya teslim edildikten sonra en geç 14 gün içinde kartınıza iade '
              'edilir. Satıcı ürünü bu 14 günde almazsa iade süresi o sürenin sonunda başlar.'
              '${o.installationMode == 'separate' ? '\n\nÜrün ayıplı veya yanlışsa ya da montaj hatalıysa ödemenizin tamamı iade edilir. '
                  'Bu durumda bize yazın: ${LegalCompanyConfig.legalEmail}' : ''}'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Caymayı bildir')),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    setState(() => _busy = true);
    try {
      final receipt = await _service.declareWithdrawal(o.jobId);
      if (!mounted) return;
      final noticeMs = receipt['noticeAtMs'];
      final noticeAt = noticeMs is num ? DateTime.fromMillisecondsSinceEpoch(noticeMs.toInt()) : DateTime.now();
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Cayma bildiriminiz alındı'),
          content: Text('Sipariş no: ${o.jobId}\n'
              'Bildirim: ${formatDateTimeTr(noticeAt)}\n\n'
              'Satıcıya ilettik. Ürünü alacağı günü sizinle kararlaştırır.\n\n'
              '${receipt['emailed'] == true ? 'Teyidi e-posta adresinize de gönderdik.' : 'Bu ekranın görüntüsünü saklayabilirsiniz.'}'),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Tamam'))],
        ),
      );
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Bildirim gönderilemedi.'), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openInvoice(String path) async {
    try {
      final url = Uri.parse(await _service.invoiceUrl(path));
      await launchUrl(url, mode: LaunchMode.externalApplication);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e, 'Fatura açılamadı.'), type: FeedbackType.error);
    }
  }

  Future<String?> _askText(String title, String hint, {bool required = true}) {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: TextField(controller: controller, maxLines: 3, decoration: InputDecoration(hintText: hint)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
          FilledButton(
            onPressed: () {
              final v = controller.text.trim();
              if (required && v.isEmpty) return;
              Navigator.pop(ctx, v);
            },
            child: const Text('Gönder'),
          ),
        ],
      ),
    );
  }

  Future<void> _cancel(ProductOrderView o) async {
    final reason = await _askText(
      'Siparişi iptal et',
      o.isPaid ? 'Neden iptal ediyorsunuz? (Ödemenizin tamamı iade edilir)' : 'Neden iptal ediyorsunuz?',
    );
    if (reason == null) return;
    await _run(() => _service.cancelOrder(o.jobId, reason), 'Sipariş iptal edildi.');
  }

  Future<void> _reportIssue(ProductOrderView o) async {
    final summary = await _askText('Sorun bildir', 'Ne oldu? Ekibimiz sizi arayacak.');
    if (summary == null) return;
    await _run(() => _service.reportIssue(o.jobId, summary), 'Bildiriminiz alındı. Ödeme sorun çözülene kadar beklemede.');
  }

  Future<void> _review(ProductOrderView o) async {
    var rating = 5;
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Siparişi değerlendir'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    onPressed: () => setLocal(() => rating = i + 1),
                    icon: Icon(i < rating ? Icons.star : Icons.star_border, color: AppTheme.accentMustard),
                  ),
                ),
              ),
              TextField(
                controller: controller,
                maxLines: 3,
                decoration: const InputDecoration(hintText: 'Ürün ve montaj hakkında yorumunuz'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Gönder')),
          ],
        ),
      ),
    );
    if (ok != true) return;
    await _run(() => _service.submitReview(o.jobId, rating, controller.text.trim()), 'Değerlendirmeniz için teşekkürler.');
    // Başarısız gönderimde düğme kalsın; yorum gerçekten kaydedildiyse kalksın.
    final exists = await _service.hasReview(o.jobId).catchError((_) => false);
    if (exists && mounted) setState(() => _reviewSent = true);
  }
}
