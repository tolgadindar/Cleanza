import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/widgets/customer/customer_team_project_section.dart';

void main() {
  group('TeamRatingForm', () {
    testWidgets('submit button stays disabled until a star is selected', (
      tester,
    ) async {
      var submitted = false;
      var stars = 0;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => TeamRatingForm(
                busy: false,
                ratingStars: stars,
                reviewCtrl: TextEditingController(),
                onRatingChanged: (s) => setState(() => stars = s),
                onSubmit: () => submitted = true,
              ),
            ),
          ),
        ),
      );

      final submitButtonFinder = find.widgetWithText(
        FilledButton,
        'Değerlendirmeyi Gönder',
      );
      expect(
        tester.widget<FilledButton>(submitButtonFinder).onPressed,
        isNull,
      );

      await tester.tap(find.byIcon(Icons.star_border).at(3));
      await tester.pump();

      expect(
        tester.widget<FilledButton>(submitButtonFinder).onPressed,
        isNotNull,
      );

      await tester.tap(submitButtonFinder);
      await tester.pump();
      expect(submitted, isTrue);
    });

    testWidgets('tapping the 3rd star fills exactly the first 3 stars', (
      tester,
    ) async {
      var stars = 0;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => TeamRatingForm(
                busy: false,
                ratingStars: stars,
                reviewCtrl: TextEditingController(),
                onRatingChanged: (s) => setState(() => stars = s),
                onSubmit: () {},
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.byIcon(Icons.star_border).at(2));
      await tester.pump();

      expect(find.byIcon(Icons.star), findsNWidgets(3));
      expect(find.byIcon(Icons.star_border), findsNWidgets(2));
    });
  });
}
