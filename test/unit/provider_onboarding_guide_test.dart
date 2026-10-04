import 'package:cleanza/core/services/provider_document_status.dart';
import 'package:cleanza/core/services/provider_onboarding_guide.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('steps follow the real usta journey, in order', () {
    final titles = ProviderOnboardingGuide.steps.map((s) => s.title).toList();
    expect(titles.length, 5);
    expect(titles.first, contains('Hesab'));
    expect(titles[2], contains('Belge'));
    expect(titles.last, contains('teklif'));
  });

  test('document step names come from the canonical document owner', () {
    final docs = ProviderOnboardingGuide.steps[2].body;
    for (final type in ProviderDocumentType.alwaysRequired) {
      expect(docs, contains(ProviderDocumentType.label(type)));
    }
  });

  test(
    'staff WhatsApp message greets by name and carries link + all steps',
    () {
      final msg = ProviderOnboardingGuide.whatsappMessage(name: 'Ali Usta');
      expect(msg, startsWith('Merhaba Ali Usta,'));
      expect(msg, contains(ProviderOnboardingGuide.providerLink));
      for (var i = 1; i <= ProviderOnboardingGuide.steps.length; i++) {
        expect(msg, contains('$i) '));
      }
    },
  );

  test('message without a name still reads naturally', () {
    final msg = ProviderOnboardingGuide.whatsappMessage();
    expect(msg, startsWith('Merhaba, Cleanza'));
  });
}
