import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/jobs/job_media_resolver.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/widgets/provider/job_listing_card.dart';

void main() {
  late StorageDownloadUrlFetcher originalFetcher;

  setUp(() {
    originalFetcher = JobMediaResolver.downloadUrlFetcher;
    JobMediaResolver.downloadUrlFetcher = (path) async {
      return 'https://firebasestorage.googleapis.com/v0/b/x/o/${Uri.encodeComponent(path)}?alt=media&token=mock';
    };
    JobMediaResolver.invalidate('job-layout-1');
  });

  tearDown(() {
    JobMediaResolver.downloadUrlFetcher = originalFetcher;
  });

  JobCard sampleJob({String? description, bool requiresDiscovery = false}) {
    return JobCard(
      id: 'job-layout-1',
      customerId: 'c1',
      title: 'Elektrik arızası',
      description: description ?? 'Salondaki priz çalışmıyor, acil bakım gerekiyor.',
      category: 'Elektrik',
      serviceType: 'Arıza',
      location: 'Konak, İzmir',
      city: 'İzmir',
      district: 'Konak',
      preferredDateType: 'today',
      preferredTimeRange: 'morning',
      offerStatus: JobOfferStatus.waitingOffers,
      createdAt: DateTime.now(),
      imageUrls: const [
        'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fphoto.jpg?alt=media&token=abc',
      ],
      hasMedia: true,
      mediaCount: 4,
      requiresDiscovery: requiresDiscovery,
      discoveryRequired: requiresDiscovery,
    );
  }

  Widget wrapCard(Widget card, {required double width}) {
    return MaterialApp(
      home: Scaffold(
        body: Center(
          child: SizedBox(
            width: width,
            child: card,
          ),
        ),
      ),
    );
  }

  group('JobMediaResolver', () {
    test('returns first image URL from imageUrls', () async {
      const url =
          'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fphoto.jpg?alt=media&token=abc';
      final items = await JobMediaResolver.resolveFromMap({
        'imageUrls': [url],
      }, jobId: 'j1');

      expect(items.length, 1);
      expect(items.first.isImage, isTrue);
      expect(items.first.url, url);
    });

    test('keeps Firebase URL query parameters intact', () async {
      const url =
          'https://firebasestorage.googleapis.com/v0/b/x/o/job_media%2Fu%2Fj%2Fphoto.jpg?alt=media&token=xyz';
      final items = await JobMediaResolver.resolveFromMap({
        'imageUrls': [url],
      }, jobId: 'j2');

      expect(items.first.url, url);
      expect(items.first.url, contains('alt=media'));
      expect(items.first.url, contains('token=xyz'));
      expect(items.first.url, contains('%2F'));
    });
  });

  group('JobListingCard layout', () {
    testWidgets('desktop layout keeps Teklif Ver button horizontal', (tester) async {
      await tester.binding.setSurfaceSize(const Size(1000, 700));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        wrapCard(
          JobListingCard(
            job: sampleJob(),
            timeAgo: 'Az önce',
            onOpenDetail: () {},
            onOfferTap: () {},
          ),
          width: 1000,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Teklif Ver'), findsOneWidget);
      final size = tester.getSize(find.text('Teklif Ver'));
      expect(size.width, greaterThan(40));
      expect(size.height, lessThan(30));
    });

    testWidgets('long title does not collapse into vertical letters', (tester) async {
      await tester.binding.setSurfaceSize(const Size(1000, 700));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        wrapCard(
          JobListingCard(
            job: sampleJob(
              description:
                  'Çok uzun açıklama metni burada yer alıyor ve iki satırda kesilmesi gerekiyor.',
            ),
            timeAgo: 'Az önce',
            onOpenDetail: () {},
            onOfferTap: () {},
          ),
          width: 1000,
        ),
      );
      await tester.pumpAndSettle();

      final titleSize = tester.getSize(find.textContaining('Elektrik'));
      expect(titleSize.width, greaterThan(100));
    });

    testWidgets('mobile layout switches to column without squeezing actions', (tester) async {
      await tester.binding.setSurfaceSize(const Size(480, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        wrapCard(
          JobListingCard(
            job: sampleJob(),
            timeAgo: 'Az önce',
            onOpenDetail: () {},
            onOfferTap: () {},
          ),
          width: 480,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Teklif Ver'), findsOneWidget);
      final buttonSize = tester.getSize(find.widgetWithText(ElevatedButton, 'Teklif Ver'));
      expect(buttonSize.width, greaterThan(120));
    });

    testWidgets(
      'discovery-only job shows "Kabul İsteği Gönder" instead of "Teklif Ver" '
      '(discovery operators send acceptance requests, not priced offers)',
      (tester) async {
        await tester.binding.setSurfaceSize(const Size(1000, 700));
        addTearDown(() => tester.binding.setSurfaceSize(null));

        await tester.pumpWidget(
          wrapCard(
            JobListingCard(
              job: sampleJob(requiresDiscovery: true),
              timeAgo: 'Az önce',
              onOpenDetail: () {},
              onOfferTap: () {},
            ),
            width: 1000,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Kabul İsteği Gönder'), findsOneWidget);
        expect(find.text('Teklif Ver'), findsNothing);
        expect(find.text('Teklifi Güncelle'), findsNothing);
      },
    );
  });
}
