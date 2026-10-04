import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/time/job_timestamp_formatter.dart';
import '../../services/price_research_service.dart';
import '../../utils/feedback_utils.dart';

/// Cloud Functions callables serialize Firestore [Timestamp]s inconsistently
/// depending on which handler produced them — either `{_seconds, ...}` (a
/// value straight off a Firestore doc) or an ISO 8601 string (an explicitly
/// formatted response field). Accept both rather than assuming one shape.
DateTime? _parseTimestamp(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  if (value is String) return DateTime.tryParse(value);
  if (value is Map) {
    final seconds = value['_seconds'] ?? value['seconds'];
    if (seconds is num) {
      return DateTime.fromMillisecondsSinceEpoch(
        (seconds * 1000).round(),
        isUtc: true,
      );
    }
  }
  return null;
}

/// Customer price-research detail card with compare / convert / cancel actions.
class CustomerPriceResearchDetailScreen extends StatefulWidget {
  const CustomerPriceResearchDetailScreen({super.key, required this.requestId});

  final String requestId;

  @override
  State<CustomerPriceResearchDetailScreen> createState() =>
      _CustomerPriceResearchDetailScreenState();
}

class _CustomerPriceResearchDetailScreenState
    extends State<CustomerPriceResearchDetailScreen> {
  final _service = PriceResearchService();
  bool _loading = true;
  bool _acting = false;
  String? _error;
  Map<String, dynamic>? _research;
  List<Map<String, dynamic>> _indications = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _service.get(widget.requestId);
      final research = Map<String, dynamic>.from(data['research'] as Map);
      final indications =
          (data['indications'] as List?)
              ?.map((e) => Map<String, dynamic>.from(e as Map))
              .toList() ??
          [];
      setState(() {
        _research = research;
        _indications = indications;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        );
        _loading = false;
      });
    }
  }

  String _statusLabel(String? raw) {
    switch (raw) {
      case 'collecting_prices':
        return 'Ustalardan fiyat bekleniyor';
      case 'price_indications_received':
        return 'Fiyat bildirimleri alındı';
      case 'customer_reviewing':
        return 'Karşılaştırma aşamasında';
      case 'converted_to_job':
        return 'İşe dönüştürüldü';
      case 'expired':
        return 'Süresi doldu';
      case 'cancelled':
        return 'İptal edildi';
      default:
        return raw ?? '-';
    }
  }

  Future<void> _cancel() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('İptal et'),
        content: const Text(
          'Fiyat araştırmasını iptal etmek istediğinize emin misiniz?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('İptal Et'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _acting = true);
    try {
      await _service.cancel(widget.requestId);
      if (!mounted) return;
      showThemedSnackBar(
        context,
        'Fiyat araştırması iptal edildi.',
        type: FeedbackType.success,
      );
      await _load();
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _acting = false);
    }
  }

  Future<void> _convert({String? indicationId}) async {
    setState(() => _acting = true);
    try {
      final result = await _service.convertToJob(
        requestId: widget.requestId,
        selectedIndicationId: indicationId,
      );
      if (!mounted) return;
      final jobId = result['convertedJobId']?.toString();
      showThemedSnackBar(
        context,
        jobId != null
            ? 'İş talebine dönüştürüldü. Devam etmek için iş kartını tamamlayın.'
            : 'Dönüştürme başlatıldı.',
        type: FeedbackType.success,
      );
      await _load();
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _acting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final research = _research;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Fiyat Araştırması',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _error!,
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    onPressed: _load,
                    child: const Text('Tekrar Dene'),
                  ),
                ],
              ),
            )
          : research == null
          ? const SizedBox.shrink()
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.accentMustard.withValues(alpha: 0.5),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Fiyat araştırması',
                          style: TextStyle(
                            color: AppTheme.accentMustard,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          research['categoryName']?.toString() ?? '-',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        Text(
                          research['serviceType']?.toString() ?? '-',
                          style: TextStyle(color: AppTheme.secondaryGrey),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _statusLabel(research['status']?.toString()),
                          style: TextStyle(color: AppTheme.textCream),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _row(
                    'Yaklaşık konum',
                    research['publicLocation']?.toString() ?? '-',
                  ),
                  _row(
                    'Kapsam özeti',
                    research['scopeSummary']?.toString() ?? '-',
                  ),
                  _row(
                    'Fiyat bildirimi',
                    '${research['indicationCount'] ?? _indications.length}',
                  ),
                  _row('Medya', '${research['mediaCount'] ?? 0} dosya'),
                  if (_parseTimestamp(research['expiresAt']) != null)
                    _row(
                      'Son tarih',
                      JobTimestampFormatter.exact(
                        _parseTimestamp(research['expiresAt']),
                      ),
                    ),
                  const SizedBox(height: 16),
                  if (_indications.isNotEmpty) ...[
                    Text(
                      'Fiyat Bildirimleri',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ..._indications.map((item) {
                      final min = item['amountMin'];
                      final max = item['amountMax'];
                      return Card(
                        color: AppTheme.surfaceOlive,
                        child: ListTile(
                          title: Text(
                            '₺$min – ₺$max',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                          subtitle: Text(
                            item['note']?.toString() ?? 'Bağlayıcı değildir.',
                            style: TextStyle(
                              color: AppTheme.secondaryGrey,
                            ),
                          ),
                          trailing:
                              research['status'] != 'converted_to_job' &&
                                  research['status'] != 'cancelled'
                              ? TextButton(
                                  onPressed: _acting
                                      ? null
                                      : () => _convert(
                                          indicationId: item['indicationId']
                                              ?.toString(),
                                        ),
                                  child: const Text('Seç'),
                                )
                              : null,
                        ),
                      );
                    }),
                  ],
                  const SizedBox(height: 16),
                  if (research['status'] != 'converted_to_job' &&
                      research['status'] != 'cancelled') ...[
                    ElevatedButton(
                      onPressed: _acting ? null : () => _convert(),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: Colors.black,
                      ),
                      child: const Text('İşe Dönüştür'),
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton(
                      onPressed: _acting ? null : _cancel,
                      child: const Text('İptal Et'),
                    ),
                  ],
                ],
              ),
            ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 130,
            child: Text(
              label,
              style: TextStyle(color: AppTheme.secondaryGrey),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(color: AppTheme.textCream),
            ),
          ),
        ],
      ),
    );
  }
}
