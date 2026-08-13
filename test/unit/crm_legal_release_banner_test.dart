import 'package:cleanza/core/legal/release/legal_release_readiness.dart';
import 'package:cleanza/screens/crm/crm_legal_management_screen.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('approved active legal documents never show draft lawyer warning', () {
    final report = LegalReleaseReadiness.evaluate(
      isSandbox: false,
      isTestData: false,
    );

    expect(report.pendingLawyerReviewVersions, isEmpty);
    expect(
      crmLegalReleaseBannerText(report),
      'HUKUKİ İNCELEME TAMAM — AKTİF BELGELER ONAYLI',
    );
    expect(crmLegalReleaseBannerText(report), isNot(contains('TASLAK')));
  });
}
