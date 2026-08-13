import 'package:cleanza/core/marketplace/category_marketplace_rules.dart';
import 'package:cleanza/core/marketplace/project_title_resolver.dart';
import 'package:cleanza/core/marketplace/request_type.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ProjectTitleResolver', () {
    test(
      'Temizlik Ev Temizligi with kitchen room does not become renovation',
      () {
        final title = ProjectTitleResolver.resolve(
          categoryId: 'temizlik',
          categoryName: 'Temizlik',
          serviceId: 'temizlik',
          serviceName: 'Ev Temizliği',
          requestType: RequestType.directService,
          answers: {
            'rooms_to_clean': ['kitchen', 'living'],
          },
        );
      expect(title, isNot(contains('Yenileme')));
      expect(title, isNot(contains('Mutfak')));
      expect(title, anyOf('Ev Temizliği', 'Temizlik'));
      },
    );

    test('Tadilat mutfak renovation still resolves project title', () {
      final title = ProjectTitleResolver.resolve(
        categoryId: 'tadilat',
        categoryName: 'Tadilat',
        serviceId: 'mutfak_tadilati',
        serviceName: 'Mutfak Tadilatı',
        requestType: RequestType.project,
        answers: {'komple_mutfak': true},
      );
      expect(title, 'Mutfak Yenileme Projesi');
    });

    test('switching from tadilat answers to temizlik uses service title', () {
      final title = ProjectTitleResolver.resolve(
        categoryId: 'temizlik',
        categoryName: 'Temizlik',
        serviceId: 'temizlik',
        serviceName: 'Ev Temizliği',
        requestType: RequestType.directService,
        answers: {
          'komple_mutfak': true,
          'rooms_to_clean': ['kitchen'],
        },
      );
      expect(title, anyOf('Ev Temizliği', 'Temizlik'));
    });

    test(
      'Boya/Badana İç Cephe Boya with "Cephe" surface answer does NOT '
      'resolve to "Çatı ve Teras Yenileme Projesi" (regression guard for '
      'the free-text substring false-positive bug)',
      () {
        final title = ProjectTitleResolver.resolve(
          categoryId: 'paint',
          categoryName: 'Boya/Badana',
          serviceId: 'ic_cephe_boya',
          serviceName: 'İç Cephe Boya',
          requestType: RequestType.project,
          answers: {
            'surfaces_to_paint': ['Duvarlar', 'Cephe'],
          },
        );
        expect(title, isNot('Çatı ve Teras Yenileme Projesi'));
      },
    );

    test(
      'Peyzaj answers mentioning "teras" in free text do NOT resolve to '
      '"Çatı ve Teras Yenileme Projesi"',
      () {
        final title = ProjectTitleResolver.resolve(
          categoryId: 'landscaping',
          categoryName: 'Peyzaj',
          serviceId: 'bahce_bakimi',
          serviceName: 'Bahçe Bakımı',
          requestType: RequestType.project,
          answers: {
            'property_type': 'Müstakil bahçe, teras katı',
          },
        );
        expect(title, isNot('Çatı ve Teras Yenileme Projesi'));
      },
    );

    test(
      'a genuine structured çatı/teras flag still resolves the roof/terrace '
      'title (structured path is preserved)',
      () {
        final title = ProjectTitleResolver.resolve(
          categoryId: 'tadilat',
          categoryName: 'Tadilat',
          serviceId: 'cati_tadilati',
          serviceName: 'Çatı Tadilatı',
          requestType: RequestType.project,
          answers: {'cati': true},
        );
        expect(title, 'Çatı ve Teras Yenileme Projesi');
      },
    );
  });
}
