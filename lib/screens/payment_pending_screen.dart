import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/marketplace/job_status_mapper.dart';
import '../core/conduct/contextual_conduct_warning_banner.dart';
import '../core/conduct/contextual_warning_catalog.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/legal_prerequisite_gate.dart';
import '../core/payment/iyzico_sandbox_payment_policy.dart';
import '../core/payment/mock_payment_policy.dart';
import '../core/payment/mock_payment_service.dart';
import '../core/payment/payment_status_poller.dart';
import '../core/pricing/customer_offer_pricing.dart';
import '../core/theme/app_theme.dart';
import '../core/users/public_display_name.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../services/payment_service.dart';
import '../utils/feedback_utils.dart';
import '../core/routing/app_routes.dart';
import '../widgets/legal/transaction_pre_information_panel.dart';
import '../widgets/payment/payment_success_dialog.dart';
import 'job_detail_screen.dart';
import '../features/products/product_marketplace_service.dart';

/// Stable customer payment-pending screen — does not auto-redirect to iyzico.
class PaymentPendingScreen extends ConsumerStatefulWidget {
  const PaymentPendingScreen({
    super.key,
    required this.jobId,
    this.acceptedOfferId,
    this.acceptedProviderId,
    this.customerTotal,
  });

  final String jobId;
  final String? acceptedOfferId;
  final String? acceptedProviderId;
  final double? customerTotal;

  @override
  ConsumerState<PaymentPendingScreen> createState() =>
      _PaymentPendingScreenState();
}

class _PaymentPendingScreenState extends ConsumerState<PaymentPendingScreen> {
  var _submittingMockPayment = false;
  var _submittingIyzicoPayment = false;
  var _openedLogged = false;
  var _preInfoConfirmed = false;

  /// Ürün + montaj siparişi: müşteri toplamı teklif belgesinden değil,
  /// `productOrderPrivate/{jobId}/customer/summary`'den gelir (agreedPrice usta tutarıdır,
  /// müşteriye asla gösterilmez).
  double? _productOrderTotal;
  var _productOrderTotalRequested = false;

  void _ensureProductOrderTotal(JobCard job) {
    if (!job.isProductInstallOrder || _productOrderTotalRequested) return;
    _productOrderTotalRequested = true;
    ProductMarketplaceService.instance.customerTotal(job.id).then((value) {
      if (mounted && value != null) setState(() => _productOrderTotal = value);
    });
  }

  double _fallbackTotal(JobCard job) => job.isProductInstallOrder
      ? (_productOrderTotal ?? widget.customerTotal ?? 0)
      : (widget.customerTotal ??
            CustomerOfferPricing.acceptedTotal(
              acceptedOfferId: job.acceptedOfferId ?? widget.acceptedOfferId,
              agreedPrice: job.agreedPrice,
              offers: ref.read(jobOffersProvider(job.id)).valueOrNull,
            ) ??
            0);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      debugPrint('PAYMENT_FLOW_PAYMENT_SCREEN_OPENED jobId=${widget.jobId}');
    });
  }

  @override
  Widget build(BuildContext context) {
    final jobAsync = ref.watch(jobByIdProvider(widget.jobId));

    return PopScope(
      canPop: true,
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.customer,
          title: 'Ödeme Bekleniyor',
        ),
        body: jobAsync.when(
          data: (job) {
            if (job == null) {
              return _messageState('İş bulunamadı.');
            }
            return _buildBody(context, job);
          },
          loading: () => Center(
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
          error: (error, _) => _messageState('İş yüklenemedi: $error'),
        ),
      ),
    );
  }

  Widget _buildBody(BuildContext context, JobCard job) {
    final customer = ref.watch(currentUserModelProvider).value;
    final staff = ref.watch(currentStaffProvider).valueOrNull;
    final isOwner = customer?.uid == job.customerId;
    final isPaid = MockPaymentPolicy.isPaymentReceived(job);
    final isAwaiting = MockPaymentPolicy.isAwaitingPayment(job);

    if (isPaid) {
      return _paymentSuccessState(job);
    }

    if (!isAwaiting) {
      debugPrint(
        'PAYMENT_FLOW_PAYMENT_SCREEN_REDIRECTED jobId=${job.id} '
        'reason=job_not_payment_pending status=${job.firestoreStatus} '
        'paymentStatus=${job.paymentStatus.name}',
      );
      debugPrint('PAYMENT_FLOW_REDIRECT_REASON job_not_awaiting_payment');
      return _messageState(
        'Bu iş ödeme bekleyen durumda değil.',
        actionLabel: 'İş Detayına Git',
        onAction: () => _openJobDetail(context),
      );
    }

    final providerId =
        job.acceptedProviderId ?? widget.acceptedProviderId ?? job.providerId;
    final offerId = job.acceptedOfferId ?? widget.acceptedOfferId;
    final providerAsync = providerId == null || providerId.isEmpty
        ? const AsyncValue<UserModel?>.data(null)
        : ref.watch(userByIdProvider(providerId));

    _ensureProductOrderTotal(job);
    final offersAsync = ref.watch(jobOffersProvider(job.id));
    final customerTotal = job.isProductInstallOrder
        ? (_productOrderTotal ?? widget.customerTotal)
        : offersAsync.maybeWhen(
      data: (offers) {
        if (offerId == null) return widget.customerTotal;
        Map<String, dynamic>? matched;
        for (final offer in offers) {
          if (offer['id'] == offerId) {
            matched = offer;
            break;
          }
        }
        if (matched == null) return widget.customerTotal;
        return CustomerOfferPricing.fromOfferMap(matched).customerTotal;
      },
      orElse: () => widget.customerTotal,
    );

    final mockVisible = MockPaymentPolicy.evaluateMockPaymentButton(
      job: job,
      customer: customer,
      staff: staff,
      isOwner: isOwner,
    );
    final iyzicoVisible = IyzicoSandboxPaymentPolicy.evaluateCheckoutButton(
      job: job,
      customer: customer,
      isOwner: isOwner,
    );

    if (!_openedLogged) {
      _openedLogged = true;
      debugPrint(
        'PAYMENT_FLOW_ROUTE_TO_PAYMENT_PENDING jobId=${job.id} '
        'mockVisible=${mockVisible.visible}',
      );
      if (!mockVisible.visible) {
        debugPrint(
          'MOCK_PAYMENT_BUTTON_HIDDEN_REASON ${mockVisible.hiddenReason}',
        );
      } else {
        debugPrint('MOCK_PAYMENT_BUTTON_VISIBLE jobId=${job.id}');
      }
    }

    return SingleChildScrollView(
      padding: EdgeInsets.all(24.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: EdgeInsets.all(16.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(
                color: AppTheme.accentMustard.withValues(alpha: 0.45),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Ödeme bekleniyor.',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w800,
                    fontSize: 18,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  job.isProductInstallOrder
                      ? 'Siparişiniz oluşturuldu. Ödeme tamamlandığında satıcı siparişi onaylar.'
                      : 'Teklifiniz onaylandı. Ödeme tamamlandığında usta işe başlayabilir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.82),
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
          SizedBox(height: 20.h),
          _infoTile('Durum', JobStatusMapper.turkishLabelForJob(job)),
          _infoTile('Ödeme durumu', job.paymentStatus.name),
          if (offerId != null && !job.isProductInstallOrder)
            _infoTile('Kabul edilen teklif', offerId),
          if (customerTotal != null && customerTotal > 0)
            _infoTile('Müşteri toplam', '₺${customerTotal.toStringAsFixed(2)}'),
          SizedBox(height: 12.h),
          providerAsync.when(
            loading: () => Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: Center(
                child: CircularProgressIndicator(color: AppTheme.accentMustard),
              ),
            ),
            error: (_, __) => _infoTile('Seçilen usta', '—'),
            data: (provider) => _infoTile(
              'Seçilen usta',
              provider == null
                  ? '—'
                  : PublicDisplayName.forProvider(provider),
            ),
          ),
          SizedBox(height: 24.h),
          if (isOwner && offerId != null)
            TransactionPreInformationPanel(
              userId: ref.read(currentUserProvider).value?.uid ?? '',
              role: 'customer',
              serviceTypeLabel: job.title,
              totalAmount:
                  customerTotal ?? _fallbackTotal(job),
              taxAmount: 0,
              platformFee: 0,
              discoveryFee: job.discoveryRequired
                  ? ((job.discoveryPricing?['customerTotal'] as num?)
                            ?.toDouble() ??
                        0)
                  : 0,
              paymentMethodLabel: mockVisible.visible
                  ? 'Test ödeme'
                  : (iyzicoVisible.visible ? 'iyzico' : '—'),
              performanceEstimate:
                  job.scheduledDate?.toIso8601String().split('T').first ??
                  'Planlanacak',
              // Ham uid değil, herkese açık usta adı.
              providerLabel: providerAsync.valueOrNull == null
                  ? 'Seçilen usta'
                  : PublicDisplayName.forProvider(providerAsync.valueOrNull!),
              isDiscoveryPayment: job.discoveryRequired,
              jobId: job.id,
              offerId: offerId,
              isTestData: job.isTestData == true,
              testRunId: job.testRunId,
              // Single confirm click now carries straight into the iyzico
              // checkout instead of just revealing a second card that needed
              // its own separate "Ödemeyi Onayla" tap — the explicit
              // checkbox + button above remains the one legally-required
              // consent step, it just isn't followed by a redundant second
              // manual step in the success path.
              onConfirmed: () {
                setState(() => _preInfoConfirmed = true);
                final total =
                    customerTotal ?? _fallbackTotal(job);
                if (iyzicoVisible.visible) {
                  _confirmIyzicoPayment(job, total, offerId);
                } else if (mockVisible.visible) {
                  _confirmMockPayment(job);
                }
              },
            ),
          if (isOwner && offerId != null) SizedBox(height: 16.h),
          if (iyzicoVisible.visible && _preInfoConfirmed)
            _buildIyzicoCard(
              job,
              customerTotal ?? _fallbackTotal(job),
              offerId!,
              environment: iyzicoVisible.environment!,
            ),
          if (mockVisible.visible && _preInfoConfirmed)
            _buildMockPaymentCard(job),
          if (!mockVisible.visible && !iyzicoVisible.visible && isOwner)
            Container(
              padding: EdgeInsets.all(14.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                ),
              ),
              child: Text(
                'Bu iş için ödeme başlatma koşulları henüz tamamlanmadı.',
                style: TextStyle(
                  color: AppTheme.secondaryGrey,
                  fontSize: 12.5,
                  height: 1.45,
                ),
              ),
            ),
          SizedBox(height: 16.h),
          OutlinedButton(
            onPressed: () => _openJobDetail(context),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.textCream,
              side: BorderSide(
                color: AppTheme.secondaryGrey.withValues(alpha: 0.45),
              ),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: const Text('İş Detayına Dön'),
          ),
        ],
      ),
    );
  }

  Widget _buildIyzicoCard(
    JobCard job,
    double amount,
    String offerId, {
    required String environment,
  }) {
    final isSandbox = environment == 'sandbox';
    return Container(
      margin: EdgeInsets.only(bottom: 16.h),
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.55),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            isSandbox ? 'iyzico Sandbox Ödeme' : 'Güvenli iyzico Ödemesi',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            isSandbox
                ? 'İzole test ödeme akışını doğrulamak için kullanın.'
                : 'Ödemeniz iyzico güvenli ödeme sayfasında tamamlanır.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          SizedBox(height: 12.h),
          ElevatedButton(
            onPressed: _submittingIyzicoPayment
                ? null
                : () => _confirmIyzicoPayment(job, amount, offerId),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.primaryOlive,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: _submittingIyzicoPayment
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Ödemeyi Onayla',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmIyzicoPayment(
    JobCard job,
    double amount,
    String offerId,
  ) async {
    setState(() => _submittingIyzicoPayment = true);
    try {
      final customer = ref.read(currentUserModelProvider).value;
      final legalOutcome = await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: LegalProtectedAction.customerPaymentInitiate,
        personaRole: 'customer',
        workspace: 'customer',
        scope: {'jobId': job.id, 'offerId': offerId, 'paymentId': job.id},
        placeholderData: {
          'customer.fullName': customer?.legalFullName ?? 'Müşteri',
          'provider.fullName': job.acceptedProviderId ?? 'Usta',
          'workPackage.title': job.title,
          'offer.customerTotal': amount.toStringAsFixed(2),
          'materialResponsibility': 'Müşteri',
          'estimatedDuration': '—',
        },
      );
      if (!mounted) return;
      if (legalOutcome == LegalGateOutcome.justAccepted) {
        // Continue straight into payment instead of stopping and making the
        // customer tap "Ödemeyi Onayla" a second time after accepting.
        LegalPrerequisiteGate.showAcceptedSnackBar(context);
      } else if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
        showThemedSnackBar(
          context,
          'Ödeme için gerekli sözleşmeleri kabul edin.',
          type: FeedbackType.warning,
        );
        return;
      }

      final outcome = await PaymentService.instance.tryStartCheckoutAndPoll(
        context,
        job: job,
        amount: amount,
        offerId: offerId,
        purpose: 'offer_accept',
      );
      if (!mounted) return;
      if (outcome == PaymentPollOutcome.paidHeld) {
        ref.invalidate(jobByIdProvider(job.id));
        final viewJob = await PaymentSuccessDialog.show(context);
        if (!mounted) return;
        if (viewJob == true) {
          _openJobDetail(context);
        } else {
          Navigator.of(context).pop();
        }
      }
    } finally {
      if (mounted) setState(() => _submittingIyzicoPayment = false);
    }
  }

  Widget _buildMockPaymentCard(JobCard job) {
    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.55),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const ContextualConductWarningBanner(
            placement: ConductWarningPlacement.payment,
            dense: true,
          ),
          Text(
            'Test Ödeme Modu',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          SizedBox(height: 8.h),
          Text(
            'Gerçek iyzico entegrasyonu olmadan iş akışını test etmek için kullanın.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          SizedBox(height: 12.h),
          ElevatedButton(
            onPressed: _submittingMockPayment
                ? null
                : () => _confirmMockPayment(job),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.primaryOlive,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            child: _submittingMockPayment
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Test Ödemesini Başarılı Say',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmMockPayment(JobCard job) async {
    setState(() => _submittingMockPayment = true);
    try {
      final customer = ref.read(currentUserModelProvider).value;
      final legalOutcome = await LegalPrerequisiteGate.satisfy(
        context,
        ref,
        actionKey: LegalProtectedAction.customerPaymentInitiate,
        personaRole: 'customer',
        workspace: 'customer',
        scope: {
          'jobId': job.id,
          'offerId': job.acceptedOfferId ?? widget.acceptedOfferId,
          'paymentId': job.id,
        },
        placeholderData: {
          'customer.fullName': customer?.legalFullName ?? 'Müşteri',
          'provider.fullName': job.acceptedProviderId ?? 'Usta',
          'workPackage.title': job.title,
          'offer.customerTotal': _fallbackTotal(job).toStringAsFixed(2),
          'materialResponsibility': 'Müşteri',
          'estimatedDuration': '—',
        },
      );
      if (!mounted) return;
      if (legalOutcome == LegalGateOutcome.justAccepted) {
        // Continue straight into payment instead of stopping and making the
        // customer tap "Ödemeyi Onayla" a second time after accepting.
        LegalPrerequisiteGate.showAcceptedSnackBar(context);
      } else if (legalOutcome != LegalGateOutcome.alreadySatisfied) {
        showThemedSnackBar(
          context,
          'Ödeme için gerekli sözleşmeleri kabul edin.',
          type: FeedbackType.warning,
        );
        return;
      }
      await MockPaymentService.instance.markMockPaymentReceived(jobId: job.id);
      if (!mounted) return;
      ref.invalidate(jobByIdProvider(job.id));
      final viewJob = await PaymentSuccessDialog.show(context);
      if (!mounted) return;
      if (viewJob == true) {
        _openJobDetail(context);
      } else {
        Navigator.of(context).pop();
      }
    } catch (e) {
      if (!mounted) return;
      final message = MockPaymentPolicy.isLocalhostOrDebug()
          ? 'Test ödemesi başarısız: $e\n'
                'jobId=${job.id}\n'
                'status=${job.firestoreStatus}\n'
                'paymentStatus=${job.paymentStatus.name}'
          : 'Ödeme işlemi tamamlanamadı. Lütfen tekrar deneyin.';
      showThemedSnackBar(context, message, type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _submittingMockPayment = false);
    }
  }

  Widget _paymentSuccessState(JobCard job) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.check_circle_outline,
              color: AppTheme.accentMustard,
              size: 56,
            ),
            SizedBox(height: 16.h),
            Text(
              'Ödeme alındı',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 20,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              job.isMockPayment
                  ? 'Test ödemesi tamamlandı.'
                  : 'Ödeme tamamlandı.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.82),
              ),
            ),
            SizedBox(height: 24.h),
            ElevatedButton(
              onPressed: () => _openJobDetail(context),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 14,
                ),
              ),
              child: const Text('İş Detayına Git'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _infoTile(String label, String value) {
    return Padding(
      padding: EdgeInsets.only(bottom: 10.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 130,
            child: Text(
              label,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12.5,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
                fontSize: 13,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _messageState(
    String message, {
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.textCream),
            ),
            if (actionLabel != null && onAction != null) ...[
              SizedBox(height: 20.h),
              ElevatedButton(
                onPressed: onAction,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                ),
                child: Text(
                  actionLabel,
                  style: TextStyle(color: AppTheme.backgroundOlive),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _openJobDetail(BuildContext context) {
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (_) => JobDetailScreen(jobId: widget.jobId)),
      // JobDetailScreen, ürün siparişini kendi sipariş ekranına yönlendirir.
    );
  }
}
