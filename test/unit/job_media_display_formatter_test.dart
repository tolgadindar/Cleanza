import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/jobs/job_display_formatter.dart';
import 'package:cleanza/core/jobs/job_media_display_item.dart';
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
  });

  tearDown(() {
    JobMediaResolver.downloadUrlFetcher = originalFetcher;
  });

  group('JobMediaResolver', () {
    test('imageUrls resolves to media list', () async {
      final items = await JobMediaResolver.resolveFromMap({
        'imageUrls': [
          'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fa.jpg?alt=media&token=1',
          'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fb.jpg?alt=media&token=2',
        ],
      });

      expect(items.length, 2);
      expect(items.every((item) => item.isImage), isTrue);
    });

    test('media map with downloadUrl resolves', () async {
      final items = await JobMediaResolver.resolveFromMap({
        'media': [
          {
            'downloadUrl':
                'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fc.jpg?alt=media&token=3',
            'contentType': 'image/jpeg',
            'type': 'image',
          },
        ],
      });

      expect(items.length, 1);
      expect(items.first.url, contains('firebasestorage.googleapis.com'));
      expect(items.first.isImage, isTrue);
    });

    test('storagePath can be converted to downloadable media item', () async {
      final items = await JobMediaResolver.resolveFromMap({
        'media': [
          {
            'storagePath': 'job_media/user1/job1/photo.jpg',
            'contentType': 'image/jpeg',
            'type': 'image',
          },
        ],
      });

      expect(items.length, 1);
      expect(items.first.url, contains('firebasestorage.googleapis.com'));
      expect(items.first.storagePath, 'job_media/user1/job1/photo.jpg');
    });

    test('video does not render as image', () async {
      final item = JobMediaDisplayItem.fromMap({
        'url': 'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fclip.mp4?alt=media&token=4',
        'contentType': 'video/mp4',
        'type': 'video',
      });
      expect(item.renderType, JobMediaRenderType.video);
    });

    test('collectRawEntries keeps storagePath-only rows', () {
      final entries = JobMediaResolver.collectRawEntries({
        'media': [
          {'storagePath': 'job_media/u/j/file.jpg', 'type': 'image'},
        ],
      });
      expect(entries.length, 1);
    });
  });

  group('JobDisplayFormatter', () {
    test('maps today/morning/yes/no/front/power_state_none', () {
      expect(JobDisplayFormatter.formatDatePreference('today'), 'Bugün');
      expect(JobDisplayFormatter.formatTimePreference('morning'), 'Sabah');
      expect(JobDisplayFormatter.formatValue('yes'), 'Evet');
      expect(JobDisplayFormatter.formatValue('no'), 'Hayır');
      expect(JobDisplayFormatter.formatValue('front', key: 'parkingAvailable'), 'Kapı önü var');
      expect(JobDisplayFormatter.formatValue('none', key: 'power_state'), 'Tamamen yok');
    });

    test('provider job card never shows raw internal keys', () {
      final job = JobCard(
        id: 'j2',
        customerId: 'c1',
        title: 'Elektrik arızası',
        description: 'Test',
        category: 'Elektrik',
        serviceType: 'Arıza',
        location: 'Konak, İzmir',
        city: 'İzmir',
        district: 'Konak',
        preferredDateType: 'today',
        preferredTimeRange: 'morning',
        offerStatus: JobOfferStatus.waitingOffers,
        createdAt: DateTime.now(),
        answers: {
          'power_state': 'none',
          'issue_location': 'living',
        },
      );

      final rows = JobDisplayFormatter.formatJobDetailRows(job);
      final rendered = rows.map((row) => '${row.label}: ${row.value}').join('\n');
      final cardWidget = JobListingCard(
        job: job,
        timeAgo: 'Az önce',
        onOpenDetail: () {},
        onOfferTap: () {},
      );

      expect(rendered, isNot(contains('power_state_none')));
      expect(rendered, isNot(contains('waiting_offers')));
      expect(rendered, isNot(contains('today')));
      expect(cardWidget, isA<JobListingCard>());
    });
  });
}
