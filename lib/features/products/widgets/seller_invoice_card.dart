import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/errors/safe_user_error.dart';
import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';
import '../pdf_picker.dart';
import '../product_marketplace_models.dart';
import '../product_marketplace_service.dart';
import 'product_ui.dart';

const _webOrdersUrl = 'https://cleanza-app-35ca2.web.app/#/provider_product_orders';

/// Completed order, seller side: everything needed to type the e-Archive
/// invoice, then upload its PDF. The payout does not wait for this.
class SellerInvoiceCard extends StatefulWidget {
  const SellerInvoiceCard({super.key, required this.jobId, required this.uploaded});
  final String jobId;
  final bool uploaded;

  @override
  State<SellerInvoiceCard> createState() => _SellerInvoiceCardState();
}

class _SellerInvoiceCardState extends State<SellerInvoiceCard> {
  ProductInvoiceInfo? _info;
  bool _busy = false;

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          e is FirebaseFunctionsException ? (e.message ?? 'İşlem yapılamadı.') : SafeUserError.messageFor(e),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _copy(String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (mounted) showThemedSnackBar(context, 'Kopyalandı.', type: FeedbackType.success);
  }

  Future<void> _upload() async {
    final bytes = await pickPdf();
    if (bytes == null || !mounted) return;
    await _run(() async {
      await ProductMarketplaceService.instance.uploadInvoice(widget.jobId, bytes);
      if (mounted) showThemedSnackBar(context, 'Fatura yüklendi, müşteriye gönderildi.', type: FeedbackType.success);
    });
  }

  Widget _row(String label, String value) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  mutedText(label),
                  Text(value.isEmpty ? '—' : value, style: TextStyle(color: AppTheme.textCream)),
                ],
              ),
            ),
            if (value.isNotEmpty)
              IconButton(
                tooltip: 'Kopyala',
                icon: Icon(Icons.copy, size: 18, color: AppTheme.secondaryGrey),
                onPressed: () => _copy(value),
              ),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final info = _info;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          titleText('Fatura'),
          const SizedBox(height: 6),
          mutedText(widget.uploaded
              ? 'Fatura yüklendi.'
              : "Bu siparişin faturasını siz kesersiniz (e-Arşiv). Bilgileri buradan kopyalayın, sonra PDF'i yükleyin."),
          const SizedBox(height: 10),
          if (info == null)
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final loaded = await ProductMarketplaceService.instance.invoiceInfo(widget.jobId);
                        if (mounted) setState(() => _info = loaded);
                      }),
              child: const Text('Fatura bilgilerini göster'),
            )
          else ...[
            _row('Müşteri ad soyad', info.customerName),
            _row('TC Kimlik No / VKN', info.identityNumber),
            _row('Adres', info.address),
            ...info.lines.map((l) => _row('${l.quantity} × ${l.title}', formatTry(l.amount))),
            _row('Toplam (KDV dahil)', formatTry(info.total)),
            mutedText('Fatura, müşterinin ödediği toplam üzerinden kesilir. Size ödenen tutar, '
                'bu toplamdan Cleanza hizmet bedeli düşüldükten sonra kalan tutardır.'),
            const SizedBox(height: 4),
            TextButton.icon(
              onPressed: () => _copy(info.asText()),
              icon: const Icon(Icons.copy_all),
              label: const Text('Hepsini kopyala'),
            ),
          ],
          const SizedBox(height: 8),
          if (canPickPdf)
            FilledButton.icon(
              onPressed: _busy ? null : _upload,
              icon: const Icon(Icons.upload_file),
              label: Text(widget.uploaded ? 'Faturayı değiştir (PDF)' : "Fatura PDF'ini yükle"),
            )
          else ...[
            mutedText("PDF'i şimdilik web sitemizden yükleyebilirsiniz."),
            TextButton(
              onPressed: () => launchUrl(Uri.parse(_webOrdersUrl), mode: LaunchMode.externalApplication),
              child: const Text("Web'de aç"),
            ),
          ],
        ],
      ),
    );
  }
}
