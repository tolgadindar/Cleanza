import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/jobs/job_display_formatter.dart';

void main() {
  group('JobDisplayFormatter.formatValue — list answers', () {
    test(
      'translates each item of a multi-choice answer instead of stringifying the whole Dart List '
      '(regression: live "Sorun Nerede?" showed "[kitchen, Room, Bathroom, Panel]" instead of Turkish labels)',
      () {
        final result = JobDisplayFormatter.formatValue(
          ['kitchen', 'room', 'bathroom', 'panel'],
          key: 'issue_location',
        );
        expect(result, isNot(contains('[')));
        expect(result, isNot(contains(']')));
        expect(result, 'Mutfak, Oda, Banyo, Pano');
      },
    );

    test('empty list falls back to a dash', () {
      final result = JobDisplayFormatter.formatValue(<String>[], key: 'issue_location');
      expect(result, '-');
    });

    test('single string value still translates as before (no regression)', () {
      final result = JobDisplayFormatter.formatValue('kitchen', key: 'issue_location');
      expect(result, 'Mutfak');
    });
  });
}
