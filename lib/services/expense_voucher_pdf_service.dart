import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

/// Renders the printable Gider Pusulası (VUK md. 234) from server-computed
/// voucher data (getExpenseVoucherPrintDocument). This is a real tax
/// document — the usta signs the printed copy by hand, so layout/fields
/// matter: satıcı (usta) kimliği, alıcı (Cleanza tüzel kişiliği), iş
/// tanımı, brüt/stopaj/net tutarlar ve iki imza alanı. Stopaj oranı burada
/// hiç hesaplanmaz/varsayılmaz — sunucudan gelen taxComponents'i olduğu
/// gibi yazdırır; oranı muhasebe, pusulayı oluştururken kendisi girer.
class ExpenseVoucherPdfService {
  static Future<void> shareVoucher(Map<String, dynamic> data) async {
    final bytes = await _build(data);
    final serial = (data['serial'] as String?) ?? 'gider_pusulasi';
    await Printing.sharePdf(bytes: bytes, filename: '$serial.pdf');
  }

  static Future<void> printVoucher(Map<String, dynamic> data) async {
    await Printing.layoutPdf(onLayout: (_) => _build(data));
  }

  static Future<Uint8List> _build(Map<String, dynamic> data) async {
    final provider = Map<String, dynamic>.from(data['provider'] as Map? ?? {});
    final payer = Map<String, dynamic>.from(data['payer'] as Map? ?? {});
    final taxComponents = (data['taxComponents'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();

    String money(num? minor) {
      if (minor == null) return '-';
      return '${(minor / 100).toStringAsFixed(2)} TL';
    }

    String dateFromMs(dynamic ms) {
      if (ms is! num) return '-';
      final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
      String two(int n) => n.toString().padLeft(2, '0');
      return '${two(d.day)}.${two(d.month)}.${d.year}';
    }

    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        build: (context) => pw.Padding(
          padding: const pw.EdgeInsets.all(32),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Center(
                child: pw.Text(
                  'GİDER PUSULASI',
                  style: pw.TextStyle(
                    fontSize: 22,
                    fontWeight: pw.FontWeight.bold,
                  ),
                ),
              ),
              pw.Center(
                child: pw.Text(
                  'Vergi Usul Kanunu md. 234 uyarınca düzenlenmiştir',
                  style: const pw.TextStyle(fontSize: 9),
                ),
              ),
              pw.SizedBox(height: 16),
              _row('Seri/Sıra No', '${data['serial'] ?? '-'}'),
              _row('Düzenlenme Tarihi', dateFromMs(data['issuedAtMs'])),
              _row(
                'Hizmetin Tamamlandığı Tarih',
                dateFromMs(data['serviceCompletionAtMs']),
              ),
              pw.SizedBox(height: 16),
              pw.Row(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Expanded(child: _party('MALI/HİZMETİ SATAN (Usta)', [
                    provider['name']?.toString() ?? '-',
                    if ((provider['identityNumber'] as String?)
                            ?.isNotEmpty ==
                        true)
                      'TC Kimlik No: ${provider['identityNumber']}',
                    if ((provider['address'] as String?)?.isNotEmpty == true)
                      provider['address'].toString(),
                  ])),
                  pw.SizedBox(width: 16),
                  pw.Expanded(child: _party('MALI/HİZMETİ ALAN (Alıcı)', [
                    payer['title']?.toString() ?? '-',
                    if ((payer['taxOffice'] as String?)?.isNotEmpty == true)
                      'Vergi Dairesi: ${payer['taxOffice']}',
                    if ((payer['taxNumber'] as String?)?.isNotEmpty == true)
                      'VKN: ${payer['taxNumber']}',
                    if ((payer['address'] as String?)?.isNotEmpty == true)
                      payer['address'].toString(),
                  ])),
                ],
              ),
              pw.SizedBox(height: 16),
              pw.Text(
                'Hizmetin Tanımı',
                style: pw.TextStyle(fontWeight: pw.FontWeight.bold),
              ),
              pw.Text('${data['serviceDescription'] ?? '-'}'),
              if ((data['jobId'] as String?)?.isNotEmpty == true)
                pw.Text(
                  'İş No: ${data['jobId']}',
                  style: const pw.TextStyle(fontSize: 9),
                ),
              pw.SizedBox(height: 16),
              pw.Divider(),
              _row('Brüt Tutar', money(data['grossMinor'] as num?)),
              ...taxComponents.map(
                (c) => _row(
                  '${c['code'] ?? 'Kesinti'} (%${(((c['rateBasisPoints'] as num?) ?? 0) / 100).toStringAsFixed(0)})',
                  '- ${money(c['amountMinor'] as num?)}',
                ),
              ),
              pw.Divider(),
              _row(
                'Net Ödenen Tutar',
                money(data['netPayableMinor'] as num?),
                bold: true,
              ),
              pw.SizedBox(height: 48),
              pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  _signatureBlock('Düzenleyen (Alıcı)'),
                  _signatureBlock('Teslim Alan (Satıcı/Usta)'),
                ],
              ),
              pw.SizedBox(height: 24),
              pw.Text(
                'Bu belge 2 (iki) nüsha düzenlenir; bir nüshası ustada, bir '
                'nüshası işletme kayıtlarında 5 yıl süreyle saklanır.',
                style: const pw.TextStyle(fontSize: 8),
              ),
            ],
          ),
        ),
      ),
    );
    return doc.save();
  }

  static pw.Widget _party(String title, List<String> lines) {
    return pw.Column(
      crossAxisAlignment: pw.CrossAxisAlignment.start,
      children: [
        pw.Text(
          title,
          style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 10),
        ),
        pw.SizedBox(height: 4),
        ...lines.map((l) => pw.Text(l, style: const pw.TextStyle(fontSize: 10))),
      ],
    );
  }

  static pw.Widget _signatureBlock(String label) {
    return pw.Column(
      crossAxisAlignment: pw.CrossAxisAlignment.center,
      children: [
        pw.Container(width: 160, height: 1, color: PdfColors.black),
        pw.SizedBox(height: 4),
        pw.Text(label, style: const pw.TextStyle(fontSize: 9)),
      ],
    );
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
