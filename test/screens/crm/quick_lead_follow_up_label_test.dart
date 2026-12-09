import 'package:cleanza/screens/crm/crm_providers_section.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('no follow-up -> no line', () {
    expect(quickLeadFollowUpLabel({'status': 'new'}), isNull);
    expect(
      quickLeadFollowUpLabel({
        'followUp': {'state': 'skipped'},
      }),
      isNull,
    );
  });

  test('reached', () {
    expect(
      quickLeadFollowUpLabel({
        'followUp': {
          'calls': [
            {'result': 'reached'},
          ],
        },
      }),
      'Elif ulaştı, hesap açması bekleniyor',
    );
  });

  test('unreached asks for a manual call', () {
    expect(
      quickLeadFollowUpLabel({
        'followUp': {
          'state': 'unreached',
          'calls': [
            {'result': 'not_reached'},
            {'result': 'not_reached'},
          ],
        },
      }),
      'Elif 2 kez aradı, ulaşamadı — elle arayın',
    );
  });

  test('in progress', () {
    expect(
      quickLeadFollowUpLabel({
        'followUp': {
          'state': 'active',
          'calls': [
            {'result': null},
          ],
        },
      }),
      'Elif 1 kez aradı',
    );
  });
}
