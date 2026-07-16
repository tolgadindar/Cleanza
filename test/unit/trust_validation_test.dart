import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/trust/trust_validation.dart';

void main() {
  group('TrustValidation', () {
    group('normalizeTurkishPhone', () {
      test('accepts +90 format', () {
        expect(
          TrustValidation.normalizeTurkishPhone('+905441995035'),
          '+905441995035',
        );
      });

      test('converts 05xx format', () {
        expect(
          TrustValidation.normalizeTurkishPhone('05441995035'),
          '+905441995035',
        );
      });

      test('rejects fake repeated digits', () {
        expect(TrustValidation.normalizeTurkishPhone('05555555555'), isNull);
        expect(TrustValidation.normalizeTurkishPhone('05123456789'), isNull);
      });

      test('rejects empty and too short', () {
        expect(TrustValidation.normalizeTurkishPhone(null), isNull);
        expect(TrustValidation.normalizeTurkishPhone(''), isNull);
        expect(TrustValidation.normalizeTurkishPhone('123'), isNull);
      });
    });

    group('validateServiceAddress', () {
      test('rejects placeholder addresses', () {
        expect(
          TrustValidation.validateServiceAddress(
            city: 'İzmir',
            district: 'Konak',
            fullAddress: 'asdasd asdasd',
          ),
          'Gerçek hizmet adresi zorunludur.',
        );
      });

      test('accepts realistic address', () {
        expect(
          TrustValidation.validateServiceAddress(
            city: 'İzmir',
            district: 'Karşıyaka',
            fullAddress: 'Atatürk Caddesi No:12 Daire:3',
          ),
          isNull,
        );
      });
    });

    group('validateProviderCanBid', () {
      test('requires approved provider', () {
        expect(
          TrustValidation.validateProviderCanBid(
            phoneNumber: '+905441995035',
            phoneVerified: true,
            isApprovedProvider: false,
          ),
          'Bu işlem için onaylı usta hesabı gerekir.',
        );
      });
    });

    group('validateJobCreatePayload', () {
      test('requires city and district', () {
        expect(
          TrustValidation.validateJobCreatePayload(
            customerId: 'uid123',
            category: 'Elektrik',
            city: null,
            district: null,
            fullAddress: 'Atatürk Caddesi No:12 Daire:3',
            description: 'Mutfak priz arızası var, elektrik gelmiyor ve tamiri gerekiyor.',
          ),
          'İl ve ilçe seçmeden iş talebi oluşturamazsın.',
        );
      });

      test('rejects fake description tokens', () {
        expect(
          TrustValidation.validateJobCreatePayload(
            customerId: 'uid123',
            category: 'Elektrik',
            city: 'İzmir',
            district: 'Konak',
            fullAddress: 'Atatürk Caddesi No:12 Daire:3',
            description: 'asdf asdf asdf asdf asdf asdf asdf asdf',
          ),
          'Gerçek hizmet bilgisi girmelisin.',
        );
      });
    });

    group('validateJobDescription', () {
      test('rejects short or placeholder descriptions', () {
        expect(TrustValidation.validateJobDescription('test'), isNotNull);
        expect(TrustValidation.validateJobDescription('kısa'), isNotNull);
        expect(
          TrustValidation.validateJobDescription('kısa açıklama'),
          'İş açıklaması çok kısa veya geçersiz.',
        );
      });

      test('accepts realistic description', () {
        expect(
          TrustValidation.validateJobDescription(
            'Mutfak lavabo tıkanıklığı var, su geri taşıyor. Acil müdahale gerekiyor.',
          ),
          isNull,
        );
      });
    });

    group('validateCustomerCanCreateJob', () {
      test('requires verified phone for jobs', () {
        expect(
          TrustValidation.validateCustomerCanCreateJob(
            email: 'a@b.com',
            phoneNumber: '+905441995035',
            phoneVerified: false,
            city: 'İzmir',
            district: 'Konak',
            fullAddress: 'Atatürk Caddesi No:12 Daire:3',
            category: 'Su Tesisatı',
            description: 'Banyo musluk arızası var, su kaçırıyor ve tamiri gerekiyor.',
          ),
          'Telefon doğrulaması zorunludur.',
        );
      });
    });
  });
}
