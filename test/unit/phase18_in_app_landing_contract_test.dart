import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  late String webIndex;
  late String customerEntry;

  setUpAll(() {
    webIndex = File('web/index.html').readAsStringSync();
    customerEntry = File('web/go/musteri.html').readAsStringSync();
  });

  test('paid social in-app browsers retain an actionable landing page', () {
    expect(webIndex, contains('var isInAppBrowser ='));
    expect(
      webIndex,
      contains("if (notice) notice.remove();"),
      reason:
          'The blocking browser hand-off notice must not cover the landing page.',
    );
    expect(webIndex, contains('Hizmet talebi oluştur'));
    expect(webIndex, contains('Usta olarak katıl'));
  });

  test('campaign attribution parameters are preserved on landing CTAs', () {
    expect(
      webIndex,
      contains("var currentQuery = window.location.search || '';"),
    );
    expect(webIndex, contains('url.searchParams.set(key, value)'));
  });

  test(
    'customer web CTA reaches the request form instead of looping to landing',
    () {
      expect(
        customerEntry,
        contains(
          "document.getElementById('web').href='/go/halletsin.html?'+p.toString()",
        ),
      );
      expect(
        customerEntry,
        isNot(contains("document.getElementById('web').href='/?'")),
      );
      expect(customerEntry, contains('Talep bırak, biz arayalım'));
    },
  );
}
