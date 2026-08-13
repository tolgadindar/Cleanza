import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/services/provider_finance_service.dart';

void main() {
  group(
    'ProviderFinanceProfile (regression: usta kaydettiği IBAN/şirket '
    'bilgilerini bir daha göremiyordu — backend maskelenmemiş alanları '
    'hiç döndürmüyordu)',
    () {
      test('fromMap parses non-sensitive fields in full', () {
        final profile = ProviderFinanceProfile.fromMap({
          'legalStatus': 'LIMITED_OR_JOINT_STOCK_COMPANY',
          'reviewStatus': 'pending_document_review',
          'paymentEligible': false,
          'requiredFields': ['legalCompanyTitle', 'iban'],
          'ibanMasked': '****1234',
          'taxNumberMasked': '****5678',
          'identityNumberMasked': null,
          'legalCompanyTitle': 'Örnek Ltd. Şti.',
          'taxOffice': 'Konak',
          'verifiedAddress': 'İzmir, Konak',
          'contactName': 'Ali',
          'contactSurname': 'Veli',
          'email': 'ali@example.com',
          'phoneNumber': '+905551112233',
        });

        expect(profile.hasSavedProfile, isTrue);
        expect(profile.legalCompanyTitle, 'Örnek Ltd. Şti.');
        expect(profile.taxOffice, 'Konak');
        expect(profile.verifiedAddress, 'İzmir, Konak');
        expect(profile.contactName, 'Ali');
        expect(profile.contactSurname, 'Veli');
        expect(profile.email, 'ali@example.com');
        expect(profile.phoneNumber, '+905551112233');
        expect(profile.ibanMasked, '****1234');
        expect(profile.taxNumberMasked, '****5678');
      });

      test('hasSavedProfile is false when no legalStatus is on file yet', () {
        final profile = ProviderFinanceProfile.fromMap({
          'reviewStatus': 'draft',
          'paymentEligible': false,
          'requiredFields': [],
        });
        expect(profile.hasSavedProfile, isFalse);
      });
    },
  );

  group('ProviderExpenseVoucher', () {
    test('fromMap parses voucher fields for the "Faturalarım" list', () {
      final voucher = ProviderExpenseVoucher.fromMap({
        'voucherId': 'p_j_pay',
        'serial': 'GP-2026-00000001',
        'state': 'issued',
        'grossMinor': 100000,
        'withheldMinor': 12500,
        'netPayableMinor': 87500,
        'serviceDescription': 'Elektrik tesisatı',
        'issuedAt': Timestamp.fromMillisecondsSinceEpoch(1700000000000),
      });

      expect(voucher.serial, 'GP-2026-00000001');
      expect(voucher.state, 'issued');
      expect(voucher.netPayableMinor, 87500);
      expect(voucher.issuedAt, isNotNull);
    });
  });
}
