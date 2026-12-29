import 'package:cleanza/core/services/provider_document_status.dart';
import 'package:cleanza/screens/crm/crm_inbox.dart';
import 'package:cleanza/screens/crm/crm_section.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Gelen Kutusu merge', () {
    test('only quick leads nobody has called yet come in', () {
      final customers = crmInboxCustomerLeads([
        {'id': 'a', 'fullName': ' Ayşe ', 'category': 'Avize', 'phone': '1'},
        {'id': 'b', 'fullName': 'Arandı', 'status': 'contacted'},
        {'id': 'c', 'status': 'new', 'providerIntent': true, 'note': 'acil'},
      ]);
      expect(customers.map((i) => i.id), ['a', 'c']);
      expect(customers.first.title, 'Ayşe');
      expect(customers.first.detail, 'Avize');
      expect(customers.last.title, 'İsimsiz talep');
      expect(customers.last.detail, 'usta olabilir · acil');

      final providers = crmInboxProviderLeads([
        {
          'id': 'p1',
          'fullName': 'Usta',
          'city': 'Ankara',
          'trades': ['Elektrik', 'Klima'],
        },
        {'id': 'p2', 'fullName': 'Kayıtlı', 'status': 'registered'},
      ]);
      expect(providers.map((i) => i.id), ['p1']);
      expect(providers.single.detail, 'Ankara · Elektrik, Klima');
      expect(providers.single.kind.section, CrmSection.providers);
    });

    test(
      'an usta with unreviewed documents comes in once, by latest upload',
      () {
        final items = crmInboxProviderDocuments([
          {
            'uid': 'u1',
            'displayName': 'Mehmet Kaya',
            'phoneNumber': '0500',
            // An approved account still hands in documents.
            'providerStatus': 'approved',
            'verificationDocuments': {
              'identity_document': {
                'status': 'pending',
                'uploadedAt': DateTime(2026, 12, 28),
              },
              'criminal_record_document': {
                'status': 'pending',
                'uploadedAt': DateTime(2026, 12, 29),
              },
              'residence_address_document': {
                'status': 'approved',
                'uploadedAt': DateTime(2026, 12, 30),
              },
            },
          },
          for (final (uid, extra) in [
            ('test', {'isTestData': true}),
            ('testAccount', {'isTestAccount': true}),
            ('closed', {'providerStatus': 'closed'}),
          ])
            {
              'uid': uid,
              ...extra,
              'verificationDocuments': {
                'identity_document': {'status': 'pending'},
              },
            },
          {
            'uid': 'reviewed',
            'verificationDocuments': {
              'identity_document': {'status': 'rejected'},
            },
          },
          {'uid': 'none'},
        ]);
        expect(items.map((i) => i.id), ['u1']);
        expect(items.single.title, 'Mehmet Kaya');
        expect(
          items.single.detail,
          'Onay bekliyor: Adli Sicil Kaydı, Kimlik Belgesi',
        );
        expect(items.single.createdAt, DateTime(2026, 12, 29));
        expect(items.single.kind.section, CrmSection.providerCapabilityReview);
      },
    );

    test('IBAN and tax details waiting for review come in', () {
      final items = crmInboxProviderFinance([
        {
          'providerId': 'f1',
          'providerName': 'Ali Demir',
          'legalStatus': 'PERSONAL_NON_TAXPAYER',
          'ibanValid': false,
          'submittedAt': {'_seconds': 1798500000, '_nanoseconds': 0},
        },
        {
          'providerId': 'f2',
          'providerName': '',
          'legalStatus': 'PRIVATE_COMPANY',
        },
        {'providerId': 'test', 'isTestData': true},
      ]);
      expect(items.map((i) => i.id), ['f1', 'f2']);
      expect(items.first.detail, contains('IBAN ve kimlik bilgisini girdi'));
      expect(items.first.detail, endsWith('IBAN geçersiz'));
      expect(items.first.createdAt, isNotNull);
      expect(items.first.kind.section, CrmSection.expenseVouchers);
      expect(items.last.title, 'İsimsiz usta');
      expect(items.last.detail, contains('IBAN ve vergi bilgisini girdi'));
    });

    test('the document query covers every type and fits one OR (30)', () {
      expect(
        ProviderDocumentType.all,
        containsAll(ProviderDocumentType.alwaysRequired),
      );
      expect(
        ProviderDocumentType.all,
        contains('fgaz_mesleki_yeterlilik_belgesi'),
      );
      expect(ProviderDocumentType.all.length, inInclusiveRange(2, 30));
      // They become field paths in the query.
      expect(
        ProviderDocumentType.all.every(RegExp(r'^[a-z_][a-z0-9_]*$').hasMatch),
        isTrue,
      );
    });

    test('our own outbound calls and closed cases stay out', () {
      final items = crmInboxCases([
        {
          'caseId': 'phone',
          'source': 'voice_ai',
          'subject': 'Telefon (YZ): Usta Başvurusu',
          'status': 'new',
        },
        {'caseId': 'out1', 'caseType': 'provider_onboarding_call'},
        {'caseId': 'out2', 'caseType': 'customer_satisfaction_call'},
        {'caseId': 'out3', 'caseType': 'custom_ai_call'},
        {'caseId': 'done', 'source': 'voice_ai', 'status': 'resolved'},
        {
          'caseId': 'apply',
          'caseType': 'provider_request',
          'applicantName': 'Mehmet',
          'applicantProfession': 'Tadilat',
          'status': 'assigned',
        },
      ]);
      expect(items.map((i) => i.id), ['phone', 'apply']);
      expect(items.first.kind, CrmInboxKind.phoneCall);
      expect(items.first.title, 'Usta Başvurusu');
      expect(items.last.kind, CrmInboxKind.supportCase);
      expect(items.last.title, 'Mehmet');
      expect(items.last.detail, startsWith('Tadilat · usta başvurusu'));
    });

    test('newest first, undated last, ties keep their order', () {
      CrmInboxItem item(String id, DateTime? at) => CrmInboxItem(
        kind: CrmInboxKind.customerLead,
        id: id,
        title: id,
        detail: '',
        createdAt: at,
      );
      final sorted = crmInboxSorted([
        item('old', DateTime(2026, 12, 1)),
        item('none1', null),
        item('new', DateTime(2026, 12, 20)),
        item('none2', null),
        item('mid', DateTime(2026, 12, 10)),
      ]);
      expect(sorted.map((i) => i.id), ['new', 'mid', 'old', 'none1', 'none2']);
    });

    test('chip counts add up to the list', () {
      final items = [
        ...crmInboxCustomerLeads([
          {'id': 'a'},
          {'id': 'b'},
        ]),
        ...crmInboxProviderLeads([
          {'id': 'p'},
        ]),
        ...crmInboxCases([
          {'caseId': 'c', 'source': 'voice_ai'},
          {'caseId': 'd'},
        ]),
      ];
      final counts = crmInboxGroupCounts(items);
      expect(counts[CrmInboxGroup.customer], 2);
      expect(counts[CrmInboxGroup.provider], 1);
      expect(counts[CrmInboxGroup.phone], 1);
      expect(counts[CrmInboxGroup.support], 1);
      expect(counts.values.reduce((a, b) => a + b), items.length);
    });

    test('every kind opens a real section and belongs to a chip', () {
      for (final kind in CrmInboxKind.values) {
        expect(CrmSection.values, contains(kind.section));
        expect(CrmInboxGroup.values, contains(kind.group));
        expect(kind.label, isNotEmpty);
      }
    });
  });
}
