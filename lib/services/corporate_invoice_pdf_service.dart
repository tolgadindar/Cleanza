import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

/// Renders a PDF from server-computed corporate invoice data
/// (getCorporateJobInvoiceData). This is an internal Cleanza record for
/// bookkeeping, NOT an official GİB e-Fatura — clearly labeled as such.
/// Real e-Fatura integration (TÜRMOB-LUCA or another GİB entegratör) will
/// replace/complement this once the account and API access are ready.
class CorporateInvoicePdfService {
  static Future<void> shareInvoice(Map<String, dynamic> data) async {
    final bytes = await _build(data);
    final invoiceNumber = (data['invoiceNumber'] as String?) ?? 'fatura';
    await Printing.sharePdf(bytes: bytes, filename: '$invoiceNumber.pdf');
  }

  static Future<void> printInvoice(Map<String, dynamic> data) async {
    await Printing.layoutPdf(onLayout: (_) => _build(data));
  }

  static Future<Uint8List> _build(Map<String, dynamic> data) async {
    final org = Map<String, dynamic>.from(data['organization'] as Map? ?? {});
    final job = Map<String, dynamic>.from(data['job'] as Map? ?? {});
    final provider = Map<String, dynamic>.from(data['provider'] as Map? ?? {});
    final amounts = Map<String, dynamic>.from(data['amounts'] as Map? ?? {});
    final currency = (data['currency'] as String?) ?? 'TRY';
    final isIndividual = data['isIndividual'] == true;

    String money(num? v) => v == null
        ? '-'
        : '${v.toStringAsFixed(2)} $currency';

    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        build: (context) => pw.Padding(
          padding: const pw.EdgeInsets.all(32),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text(
                'Cleanza — Dahili Fatura / Dekont',
                style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold),
              ),
              pw.SizedBox(height: 4),
              pw.Container(
                padding: const pw.EdgeInsets.all(8),
                decoration: pw.BoxDecoration(border: pw.Border.all(width: 0.5)),
                child: pw.Text(
                  'Bu belge resmi bir e-Fatura DEĞİLDİR. Yalnızca Cleanza içi '
                  'muhasebe/kayıt amaçlıdır.',
                  style: pw.TextStyle(fontSize: 9, fontStyle: pw.FontStyle.italic),
                ),
              ),
              pw.SizedBox(height: 16),
              pw.Text('Belge No: ${data['invoiceNumber'] ?? '-'}'),
              pw.Text('Tarih: ${(data['issuedAt'] as String?)?.substring(0, 10) ?? '-'}'),
              pw.SizedBox(height: 16),
              pw.Text(
                isIndividual ? 'Müşteri' : 'Kurum',
                style: pw.TextStyle(fontWeight: pw.FontWeight.bold),
              ),
              pw.Text('${org['legalName'] ?? '-'}'),
              if ((org['taxNumber'] as String?)?.isNotEmpty == true)
                pw.Text('VKN: ${org['taxNumber']}'),
              if ((org['invoiceAddress'] as String?)?.isNotEmpty == true)
                pw.Text('${org['invoiceAddress']}'),
              if ((org['invoiceEmail'] as String?)?.isNotEmpty == true)
                pw.Text('${org['invoiceEmail']}'),
              pw.SizedBox(height: 16),
              pw.Text('Hizmet', style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
              pw.Text('${job['title'] ?? job['category'] ?? '-'}'),
              pw.Text('İş No: ${job['id'] ?? '-'}'),
              if ((provider['name'] as String?)?.isNotEmpty == true)
                pw.Text('Usta: ${provider['name']}'),
              pw.SizedBox(height: 16),
              pw.Divider(),
              _row('Hizmet Bedeli', money((amounts['providerAmount'] as num?))),
              _row('Cleanza Platform Bedeli', money((amounts['platformFeeNet'] as num?))),
              _row(
                'KDV (%${(((amounts['vatRate'] as num?) ?? 0) * 100).toStringAsFixed(0)})',
                money((amounts['platformFeeVat'] as num?)),
              ),
              pw.Divider(),
              _row(
                'Toplam',
                money((amounts['customerTotal'] as num?)),
                bold: true,
              ),
            ],
          ),
        ),
      ),
    );
    return doc.save();
  }

  static pw.Widget _row(String label, String value, {bool bold = false}) {
    final style = pw.TextStyle(
      fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
    );
    return pw.Padding(
      padding: const pw.EdgeInsets.symmetric(vertical: 2),
      child: pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text(label, style: style),
          pw.Text(value, style: style),
        ],
      ),
    );
  }
}
