import 'package:cleanza/features/products/product_marketplace_models.dart';
import 'package:cleanza/screens/tax_settings_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('parseTlAmount', () {
    test('reads the ways an usta types a price', () {
      expect(parseTlAmount('1.500'), 1500);
      expect(parseTlAmount('1.500,00'), 1500);
      expect(parseTlAmount('1500'), 1500);
      expect(parseTlAmount('1500,5'), 1500.5);
      expect(parseTlAmount('1500.50'), 1500.5);
      expect(parseTlAmount('12.345.678'), 12345678);
      expect(parseTlAmount(' 1.500 TL '), 1500);
      expect(parseTlAmount('₺250'), 250);
      expect(parseTlAmount('0'), 0);
    });

    test('refuses what is not clearly one amount', () {
      for (final raw in ['', 'abc', '-5', '1,500', '1,500.00', '1.50.0', '15.00,5', '500-600']) {
        expect(parseTlAmount(raw), isNull, reason: raw);
      }
    });

    test('a stored amount reads back unchanged', () {
      for (final v in [1500, 1500.5, 0.75, 250000]) {
        expect(parseTlAmount(tlInputText(v)), v);
      }
      expect(tlInputText(1500.0), '1500');
      expect(tlInputText(1500.5), '1500,5');
    });
  });

  group('productFormError (same limits as the server)', () {
    String? check({
      String title = 'Salon avizesi',
      String description = 'Yirmi karakterden uzun bir açıklama.',
      String price = '1.500',
      String extraFee = '0',
      int images = 3,
    }) =>
        productFormError(
          title: title,
          description: description,
          price: price,
          extraFee: extraFee,
          imageCount: images,
        );

    test('accepts a complete form', () {
      expect(check(), isNull);
      expect(check(extraFee: ''), isNull);
      expect(check(title: 'a' * 80, description: 'a' * 2000, images: 10), isNull);
    });

    test('title 5-80', () {
      expect(check(title: 'abcd'), contains('5–80'));
      expect(check(title: 'a' * 81), contains('5–80'));
    });

    test('description 20-2000', () {
      expect(check(description: 'a' * 19), contains('20–2000'));
      expect(check(description: 'a' * 2001), contains('20–2000'));
    });

    test('price and extra fee must be readable', () {
      expect(check(price: ''), contains('fiyat'));
      expect(check(price: '0'), contains('fiyat'));
      expect(check(extraFee: 'yok'), contains('montaj'));
    });

    test('3-10 photos', () {
      expect(check(images: 2), contains('3–10'));
      expect(check(images: 11), contains('3–10'));
    });
  });

  test('finance review codes are never shown raw', () {
    const serverCodes = [
      'draft',
      'information_incomplete',
      'pending_document_review',
      'pending_accounting_review',
      'approved_for_invoice',
      'approved_for_expense_voucher',
      'tax_registration_required',
      'rejected',
      'suspended',
    ];
    for (final code in serverCodes) {
      expect(financeStatusLabel(code), isNot(anyOf(contains('_'), 'Bilinmiyor')), reason: code);
    }
  });
}
