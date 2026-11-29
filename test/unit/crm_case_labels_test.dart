import 'package:cleanza/screens/crm/crm_case_labels.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('status and priority get Turkish labels, unknown values stay readable', () {
    expect(crmCaseStatusLabel('waiting_for_customer'), 'Müşteri / aday bekleniyor');
    expect(crmCaseStatusLabel('resolved'), 'Çözüldü');
    expect(crmCaseStatusLabel('brand_new_status'), 'brand_new_status');
    expect(crmCaseStatusLabel(null), '—');
    expect(crmCasePriorityLabel('critical'), 'Kritik');
    expect(crmCaseActionLabel('resolution'), 'Çözüldü olarak işaretlendi');
  });

  test('only resolved and closed cases count as closed', () {
    expect(crmCaseIsClosed('resolved'), isTrue);
    expect(crmCaseIsClosed('closed'), isTrue);
    expect(crmCaseIsClosed('assigned'), isFalse);
    expect(crmCaseIsClosed('waiting_for_customer'), isFalse);
    expect(crmCaseIsClosed(null), isFalse);
  });
}
