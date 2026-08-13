import 'package:cleanza/core/marketplace/customer_cancellation_policy.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/widgets/customer/customer_universal_cancel_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Widget-level proof that [CustomerUniversalCancelSection] — the single
/// placement used by both Aktif İşim and İş Detayı — renders "Talebi İptal
/// Et" purely from [CustomerCancellationPolicy], for every customer request
/// type/category, with no per-category branching in the widget itself.
void main() {
  const uid = 'cust-1';

  JobCard job({required String status, String? organizationId}) {
    return JobCard(
      id: 'job-1',
      customerId: uid,
      title: 'Test iş',
      description: 'Açıklama en az otuz karakter olmalıdır test.',
      category: 'Su Tesisatı',
      city: 'İzmir',
      district: 'Konak',
      location: 'Konak, İzmir',
      createdAt: DateTime.now(),
      status: JobStatus.pending,
      firestoreStatus: status,
      paymentStatus: PaymentStatus.odemeAlinmadi,
      organizationId: organizationId,
    );
  }

  Widget harness(JobCard job) {
    return ProviderScope(
      overrides: [
        currentUserModelProvider.overrideWith(
          (ref) => Stream.value(
            UserModel(
              uid: uid,
              email: 'cust@test.cleanza.com.tr',
              userType: 'customer',
              createdAt: DateTime.now(),
            ),
          ),
        ),
      ],
      child: MaterialApp(
        home: Scaffold(body: CustomerUniversalCancelSection(job: job)),
      ),
    );
  }

  Future<void> pumpUntilLoaded(WidgetTester tester, Widget widget) async {
    await tester.pumpWidget(widget);
    await tester.pump();
  }

  group('CustomerUniversalCancelSection — global category coverage', () {
    final directCancelCases = <String, String>{
      'direct service (waiting offers)': JobStatusValue.waitingOffers,
      'quote (offer received)': JobStatusValue.offerReceived,
      'discovery (request open)': JobStatusValue.discoveryRequestOpen,
      'project (project desk review)': JobStatusValue.projectReviewRequired,
      'maintenance (implementation workplan)':
          JobStatusValue.implementationWorkplanActive,
    };

    directCancelCases.forEach((label, status) {
      testWidgets('$label shows Talebi İptal Et', (tester) async {
        await pumpUntilLoaded(tester, harness(job(status: status)));
        expect(
          find.text(CustomerCancellationPolicy.directCancelLabel),
          findsOneWidget,
        );
      });
    });

    testWidgets('provider en route requires review, not direct cancel', (
      tester,
    ) async {
      await pumpUntilLoaded(
        tester,
        harness(job(status: JobStatusValue.providerOnTheWay)),
      );
      expect(
        find.text(CustomerCancellationPolicy.directCancelLabel),
        findsNothing,
      );
      expect(
        find.text(CustomerCancellationPolicy.requestReviewLabel),
        findsOneWidget,
      );
    });

    testWidgets('terminal (cancelled) job hides cancellation entirely', (
      tester,
    ) async {
      await pumpUntilLoaded(
        tester,
        harness(job(status: JobStatusValue.cancelled)),
      );
      expect(
        find.text(CustomerCancellationPolicy.directCancelLabel),
        findsNothing,
      );
      expect(
        find.text(CustomerCancellationPolicy.requestReviewLabel),
        findsNothing,
      );
    });

    testWidgets('terminal (completed) job hides cancellation entirely', (
      tester,
    ) async {
      await pumpUntilLoaded(
        tester,
        harness(job(status: JobStatusValue.completed)),
      );
      expect(
        find.text(CustomerCancellationPolicy.directCancelLabel),
        findsNothing,
      );
    });

    testWidgets('corporate-owned job for a different actor hides cancel', (
      tester,
    ) async {
      // job.customerId is the requester (not this viewer) — the shared
      // policy already supports corporateMembershipRole (see
      // customer_cancellation_policy_test.dart), but no screen currently
      // threads a resolved org role into this widget, so a non-owning
      // corporate viewer correctly sees no cancel action here.
      await pumpUntilLoaded(
        tester,
        harness(
          JobCard(
            id: 'job-2',
            customerId: 'creator-1',
            title: 'Kurumsal iş',
            description: 'Açıklama en az otuz karakter olmalıdır test.',
            category: 'Su Tesisatı',
            city: 'İzmir',
            district: 'Konak',
            location: 'Konak, İzmir',
            createdAt: DateTime.now(),
            status: JobStatus.pending,
            firestoreStatus: JobStatusValue.waitingOffers,
            paymentStatus: PaymentStatus.odemeAlinmadi,
            organizationId: 'org-1',
          ),
        ),
      );
      expect(
        find.text(CustomerCancellationPolicy.directCancelLabel),
        findsNothing,
      );
    });

    testWidgets(
      'as bottomNavigationBar (İş Detayı placement) sizes to content, not full screen',
      (tester) async {
        // Regression test: the widget's root Column previously had no
        // mainAxisSize, so when Scaffold gave it loose bottomNavigationBar
        // constraints it expanded to fill nearly the whole screen height,
        // squeezing body to ~0px (job_detail_screen.dart's real placement).
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              currentUserModelProvider.overrideWith(
                (ref) => Stream.value(
                  UserModel(
                    uid: uid,
                    email: 'cust@test.cleanza.com.tr',
                    userType: 'customer',
                    createdAt: DateTime.now(),
                  ),
                ),
              ),
            ],
            child: MaterialApp(
              home: Scaffold(
                body: const Center(child: Text('BODY_MARKER')),
                bottomNavigationBar: CustomerUniversalCancelSection(
                  job: job(status: JobStatusValue.waitingOffers),
                ),
              ),
            ),
          ),
        );
        await tester.pump();

        final sectionHeight = tester
            .getSize(find.byType(CustomerUniversalCancelSection))
            .height;
        expect(
          sectionHeight,
          lessThan(200),
          reason:
              'bottomNavigationBar must shrink-wrap its content; a full-height '
              'result means the body above it is being squeezed to ~0px.',
        );
        expect(find.text('BODY_MARKER'), findsOneWidget);
        final bodyMarkerSize = tester.getSize(find.text('BODY_MARKER'));
        expect(bodyMarkerSize.height, greaterThan(0));
      },
    );
  });
}
