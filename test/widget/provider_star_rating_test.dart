import 'package:cleanza/core/marketplace/provider_rating_resolver.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/widgets/customer/provider_star_rating.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  Future<void> pump(WidgetTester tester, Map<String, dynamic> provider) =>
      tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ProviderStarRating(
              rating: ProviderRatingResolver.resolve(
                UserModel.fromMap({'uid': 'u1', ...provider}),
              ),
            ),
          ),
        ),
      );

  testWidgets('an usta without reviews has no stars and no score', (t) async {
    await pump(t, {});
    expect(find.text('Yeni usta'), findsOneWidget);
    expect(find.byType(Icon), findsNothing);
    expect(find.text('5,0'), findsNothing);
  });

  testWidgets('a reviewed usta shows the real score', (t) async {
    await pump(t, {'rating': 4.8, 'reviewCount': 3});
    expect(find.text('4,8'), findsOneWidget);
    expect(find.byIcon(Icons.star_rounded), findsNWidgets(5));
    expect(find.text('Yeni usta'), findsNothing);
  });
}
