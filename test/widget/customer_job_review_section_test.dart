import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/review_model.dart';
import 'package:cleanza/widgets/customer/customer_job_review_section.dart';

void main() {
  testWidgets('shows the "Ustayı Değerlendir" CTA when no review exists yet', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          jobReviewsProvider(
            'job1',
          ).overrideWith((ref) => Stream.value(const [])),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: CustomerJobReviewSection(
              jobId: 'job1',
              providerId: 'provider1',
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Ustayı Değerlendir'), findsOneWidget);
    expect(find.text('Değerlendirmeniz için teşekkürler.'), findsNothing);
  });

  testWidgets('shows a thank-you confirmation once a review already exists', (
    tester,
  ) async {
    final review = ReviewModel(
      id: 'job1',
      providerId: 'provider1',
      customerId: 'customer1',
      jobId: 'job1',
      rating: 4,
      comment: 'İyi iş çıkardı.',
      createdAt: DateTime(2026),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          jobReviewsProvider(
            'job1',
          ).overrideWith((ref) => Stream.value([review])),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: CustomerJobReviewSection(
              jobId: 'job1',
              providerId: 'provider1',
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Değerlendirmeniz için teşekkürler.'), findsOneWidget);
    expect(find.text('Ustayı Değerlendir'), findsNothing);
  });

  testWidgets('renders nothing when the job has no assigned provider', (
    tester,
  ) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(
          home: Scaffold(
            body: CustomerJobReviewSection(jobId: 'job1', providerId: ''),
          ),
        ),
      ),
    );

    await tester.pump();

    expect(find.byType(SizedBox), findsWidgets);
    expect(find.text('Ustayı Değerlendir'), findsNothing);
  });
}
