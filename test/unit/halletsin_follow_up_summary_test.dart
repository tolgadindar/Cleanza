import 'package:cleanza/screens/crm/widgets/crm_halletsin_leads_card.dart';
import 'package:flutter_test/flutter_test.dart';

/// CRM "Halletsin talepleri" card: one line about the server-side automatic
/// follow-up (customer_lead_follow_up.ts writes `followUp`).
void main() {
  test('no follow-up → no line', () {
    expect(halletsinFollowUpSummary(null), isNull);
    expect(halletsinFollowUpSummary({'state': 'weird'}), isNull);
  });

  test('shows SMS and call counts while running and when finished', () {
    expect(
      halletsinFollowUpSummary({'state': 'active', 'smsCount': 1, 'callCount': 0}),
      'Otomatik takip sürüyor: SMS 1 · Arama 0',
    );
    expect(
      halletsinFollowUpSummary({'state': 'done', 'smsCount': 2, 'callCount': 2}),
      'Otomatik takip bitti: SMS 2 · Arama 2',
    );
  });

  test('explains why it stopped or never started', () {
    expect(
      halletsinFollowUpSummary({
        'state': 'stopped',
        'reason': 'status_changed',
        'smsCount': 1,
        'callCount': 1,
      }),
      'Otomatik takip durdu (arandı olarak işaretlendi): SMS 1 · Arama 1',
    );
    expect(
      halletsinFollowUpSummary({'state': 'skipped', 'reason': 'phone_recent'}),
      'Otomatik takip yok (aynı numara son 7 günde takip edildi)',
    );
    expect(
      halletsinFollowUpSummary({'state': 'skipped', 'reason': 'robot_suspect'}),
      'Otomatik takip yok (robot olabilir)',
    );
  });
}
