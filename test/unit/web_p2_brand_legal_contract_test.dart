import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Web P2 brand and legal content contracts', () {
    test('registered legal entity is present on active landing surfaces', () {
      const entity = 'Tdi Bilişim Ticaret Limited Şirketi';
      final site = File('web-landing/lib/site.ts').readAsStringSync();
      expect(site, contains(entity));
      expect(site, isNot(contains('[REGISTERED_LEGAL_ENTITY_NAME]')));

      final footer = File('web-landing/components/SiteFooter.tsx').readAsStringSync();
      expect(footer, contains('REGISTERED_LEGAL_ENTITY'));
    });

    test('approved master logo source and derived app logo exist', () {
      expect(File('assets/brand/cleanza-master.png').existsSync(), isTrue);
      expect(File('assets/images/cleanza-logo.png').existsSync(), isTrue);
      final bytes = File('assets/images/cleanza-logo.png').lengthSync();
      expect(bytes, lessThan(150 * 1024));
      expect(File('web-landing/public/cleanza-logo.png').existsSync(), isTrue);
      expect(File('web-landing/public/cleanza-logo.svg').existsSync(), isFalse);
    });

    test('technical package id unchanged', () {
      final gradle = File('android/app/build.gradle.kts').readAsStringSync();
      expect(gradle, contains('com.birtakimyazilim.cleanza'));
    });
  });
}
