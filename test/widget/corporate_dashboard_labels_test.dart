import 'package:cleanza/core/corporate/corporate_dashboard_snapshot.dart';
import 'package:cleanza/screens/corporate/corporate_dashboard_body.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('corporate dashboard never exposes raw state or location ids', (
    tester,
  ) async {
    final snapshot = CorporateDashboardSnapshot(
      openRequests: const [
        CorporateDashboardItem(
          id: 'job-1',
          title: 'Periyodik bakım',
          status: 'waiting_offers',
          categoryId: 'periodic_maintenance',
          serviceLocationId: 'internal-location-42',
        ),
      ],
      approvalWaiting: const [
        CorporateDashboardItem(
          id: 'job-approval-1',
          title: 'İlaçlama talebi',
          status: 'approval_required',
          categoryId: 'pest_control',
          serviceLocationId: 'internal-location-42',
        ),
      ],
      activeProjects: const [],
      upcomingMaintenance: const [],
      overdueMaintenance: const [],
      completedVisits: const [],
      reports: [
        CorporateReportRecord(
          recordId: 'report-1',
          organizationId: 'org-1',
          kind: 'pest_control',
          categoryId: 'pest_control',
          completedAt: DateTime.utc(2026, 8, 7),
          serviceLocationId: 'internal-location-42',
        ),
      ],
      locationHistory: const [],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CorporateDashboardBody(snapshot: snapshot)),
      ),
    );

    expect(find.textContaining('waiting_offers'), findsNothing);
    expect(find.textContaining('approval_required'), findsNothing);
    expect(find.textContaining('periodic_maintenance'), findsNothing);
    expect(find.textContaining('pest_control'), findsNothing);
    expect(find.textContaining('internal-location-42'), findsNothing);
    expect(find.textContaining('Ustalardan teklif bekleniyor'), findsOneWidget);
    expect(find.textContaining('Kurumsal onay bekleniyor'), findsOneWidget);
    expect(find.textContaining('Kayıtlı hizmet noktası'), findsWidgets);

    await tester.scrollUntilVisible(
      find.textContaining('İlaçlama raporu'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('İlaçlama raporu'), findsOneWidget);
  });

  testWidgets('corporate reports hide backend entity ids', (tester) async {
    final report = CorporateReportRecord(
      recordId: 'report-secret',
      organizationId: 'org-secret',
      kind: 'pest_control',
      categoryId: 'pest_control',
      completedAt: DateTime.utc(2026, 8, 7),
      serviceLocationId: 'location-secret',
      providerId: 'provider-secret',
      teamId: 'team-secret',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CorporateReportsBody(
            reports: [report],
            locationHistory: const [],
          ),
        ),
      ),
    );

    for (final raw in [
      'pest_control',
      'location-secret',
      'provider-secret',
      'team-secret',
    ]) {
      expect(find.textContaining(raw), findsNothing);
    }
    expect(find.textContaining('İlaçlama raporu'), findsOneWidget);
    expect(find.textContaining('Kayıtlı hizmet noktası'), findsOneWidget);
    expect(find.textContaining('Atanmış usta'), findsOneWidget);
    expect(find.textContaining('Atanmış ekip'), findsOneWidget);
  });
}
