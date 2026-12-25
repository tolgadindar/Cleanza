import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/features/products/screens/seller_products_screen.dart';
import 'package:cleanza/screens/crm/crm_commission_invoices_screen.dart';
import 'package:cleanza/screens/crm/crm_products_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

ProductOrderView _order(ProductOrderStage stage, {Map<String, dynamic>? invoice}) => ProductOrderView(
      jobId: 'j1',
      title: 'Avize',
      customerId: 'c1',
      sellerId: 'p1',
      district: 'Konak',
      stage: stage,
      status: 'completed',
      items: const [],
      providerAmount: 0,
      isTestData: false,
      isPaid: true,
      raw: {
        'productOrder': {if (invoice != null) 'invoice': invoice},
      },
    );

void main() {
  test('vergi levhası: yalnız fatura için onaylı şirket profili satabilir', () {
    TaxPlateState of(String? legal, String review, bool eligible) =>
        TaxPlateState.of(legalStatus: legal, reviewStatus: review, paymentEligible: eligible);
    expect(of('PRIVATE_COMPANY', 'approved_for_invoice', true), TaxPlateState.ok);
    expect(of('PRIVATE_COMPANY', 'pending_document_review', false), TaxPlateState.inReview);
    expect(of('PERSONAL_NON_TAXPAYER', 'approved_for_expense_voucher', true), TaxPlateState.missing);
    expect(of('PERSONAL_NON_TAXPAYER', 'pending_accounting_review', false), TaxPlateState.missing);
    expect(of(null, 'draft', false), TaxPlateState.missing);
  });

  test('fatura yalnız tamamlanan ve PDF yüklenmemiş siparişte eksik sayılır', () {
    expect(_order(ProductOrderStage.completed).invoiceMissing, isTrue);
    final uploaded = _order(ProductOrderStage.completed, invoice: {'path': 'productOrders/j1/p1/fatura_1.pdf'});
    expect(uploaded.invoiceMissing, isFalse);
    expect(uploaded.invoicePath, 'productOrders/j1/p1/fatura_1.pdf');
    expect(_order(ProductOrderStage.accepted).invoiceMissing, isFalse);
  });

  test('fatura bilgileri sunucudan okunur ve tek metin olarak kopyalanır', () {
    final info = ProductInvoiceInfo.fromMap({
      'customerName': 'Deneme Alıcı',
      'identityNumber': '10000000146',
      'address': 'Deneme Mahallesi, Konak/İzmir',
      'lines': [
        {'title': 'Avize', 'quantity': 1, 'amount': 2800},
        {'title': 'Montaj hizmeti', 'quantity': 1, 'amount': 445},
      ],
      'total': 3245,
    });
    expect(info.lines, hasLength(2));
    expect(info.asText(), contains('1 x Montaj hizmeti: 445.00 TL'));
    expect(info.asText(), endsWith('Toplam (KDV dahil): 3245.00 TL'));
  });

  testWidgets('vergi levhası uyarısı finans ekranına götürür; incelemede düğme yok', (tester) async {
    var opened = 0;
    Future<void> pump(TaxPlateState state) => tester.pumpWidget(MaterialApp(
          home: Scaffold(body: TaxPlateNotice(state: state, onOpenFinance: () => opened++)),
        ));
    await pump(TaxPlateState.missing);
    expect(
      find.text('Ürün satışı için vergi levhası gerekir. Vergi levhanız varsa finans bilgilerinizden ekleyin.'),
      findsOneWidget,
    );
    await tester.tap(find.text('Finans bilgilerine git'));
    expect(opened, 1);
    await pump(TaxPlateState.inReview);
    expect(find.text('Vergi bilgileriniz inceleniyor. Onaylanınca ürün ekleyebilirsiniz.'), findsOneWidget);
    expect(find.text('Finans bilgilerine git'), findsNothing);
  });

  test('komisyon ayları: içinde bulunulan ay ilk sırada, yıl geçişi doğru', () {
    final months = commissionMonths(DateTime(2027, 1, 15));
    expect(months.take(3), ['2027-01', '2026-12', '2026-11']);
    expect(months, hasLength(12));
    expect(commissionMonthLabel('2026-12'), 'Aralık 2026');
  });

  testWidgets('komisyon kartı: kesilen tekrar işaretlenemez, süren ay işaretlenemez', (tester) async {
    Future<void> pump({Map<String, dynamic>? issued, VoidCallback? onMark}) =>
        tester.pumpWidget(MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: CommissionInvoiceCard(
                row: {
                  'providerName': 'Deneme Usta',
                  'net': 687.5,
                  'vat': 137.5,
                  'total': 825,
                  'orders': const [],
                  'issued': issued,
                },
                onMark: onMark,
              ),
            ),
          ),
        ));
    var marked = 0;
    await pump(onMark: () => marked++);
    await tester.tap(find.text('Kesildi olarak işaretle'));
    expect(marked, 1);
    await pump();
    expect(find.text('Ay bitince işaretlenebilir.'), findsOneWidget);
    await pump(issued: {'invoiceNo': 'CLZ1', 'invoiceDate': '2026-12-01', 'total': 825}, onMark: () {});
    expect(find.text('Kesildi: CLZ1 · 2026-12-01'), findsOneWidget);
    expect(find.text('Kesildi olarak işaretle'), findsNothing);
    expect(find.textContaining('tutar değişti'), findsNothing);
  });

  testWidgets('CRM yalnız eksik fatura varsa işaret gösterir', (tester) async {
    Future<void> pump(List<ProductOrderView> orders) => tester.pumpWidget(MaterialApp(
          home: Scaffold(body: InvoiceMissingNotice(orders: orders, sellerNames: const {'p1': 'Deneme Usta'})),
        ));
    await pump(const []);
    expect(find.textContaining('Faturası yüklenmemiş'), findsNothing);
    await pump([_order(ProductOrderStage.completed)]);
    expect(find.text('Faturası yüklenmemiş sipariş: 1'), findsOneWidget);
  });
}
