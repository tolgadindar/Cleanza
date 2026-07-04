import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/jobs/job_display_formatter.dart';
import 'package:cleanza/core/jobs/job_media_display_item.dart';
import 'package:cleanza/models/job_card.dart';

void main() {
  group('JobMediaDisplayItem', () {
    test('imageUrls list becomes 4 media items', () {
      final items = JobMediaDisplayItem.fromSources(
        imageUrls: List.generate(
          4,
          (i) =>
              'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fphoto$i.jpg?alt=media&token=t$i',
        ),
      );
      expect(items.length, 4);
      expect(items.every((item) => item.isImage), isTrue);
    });

    test('imageUrls list becomes media items', () {
      final items = JobMediaDisplayItem.fromSources(
        imageUrls: const [
          'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fphoto.jpg?alt=media&token=abc',
          'https://firebasestorage.googleapis.com/v0/b/x/o/job%2Fphoto2.png?alt=media&token=def',
        ],
      );
      expect(items.length, 2);
    });

    test('image URL renders as image item', () {
      final item = JobMediaDisplayItem.fromMap({
        'url': 'https://example.com/files/photo.jpeg?alt=media&token=1',
        'contentType': 'image/jpeg',
      });
      expect(item.renderType, JobMediaRenderType.image);
    });

    test('video URL renders as video item', () {
      final item = JobMediaDisplayItem.fromMap({
        'url': 'https://example.com/files/clip.mp4?alt=media&token=1',
        'contentType': 'video/mp4',
      });
      expect(item.renderType, JobMediaRenderType.video);
    });

    test('unknown URL renders as file item', () {
      final item = JobMediaDisplayItem.fromMap({
        'url': 'https://example.com/files/document.bin?alt=media&token=1',
      });
      expect(item.renderType, JobMediaRenderType.file);
    });

    test('JobCard displayMedia merges media and imageUrls', () {
      final job = JobCard(
        id: 'j1',
        customerId: 'c1',
        title: 'Test',
        description: 'Desc',
        category: 'Elektrik',
        location: 'Konak',
        createdAt: DateTime.now(),
        imageUrls: const ['https://example.com/a.jpg'],
        media: const [
          {
            'url': 'https://example.com/b.mp4',
            'contentType': 'video/mp4',
            'type': 'video',
          },
        ],
        hasMedia: true,
      );
      expect(job.displayMedia.length, 2);
    });
  });

  group('JobDisplayFormatter', () {
    test('power_state none => Tamamen yok', () {
      expect(JobDisplayFormatter.formatValue('none', key: 'power_state'), 'Tamamen yok');
    });

    test('issue_location living => Salon', () {
      expect(JobDisplayFormatter.formatValue('living', key: 'issue_location'), 'Salon');
    });

    test('today and morning translate to Turkish', () {
      expect(JobDisplayFormatter.formatDatePreference('today'), 'Bugün');
      expect(JobDisplayFormatter.formatTimePreference('morning'), 'Sabah');
    });

    test('yes/no => Evet/Hayır', () {
      expect(JobDisplayFormatter.formatValue('yes'), 'Evet');
      expect(JobDisplayFormatter.formatValue('no'), 'Hayır');
    });

    test('formatted job detail rows contain no raw English keys', () {
      final job = JobCard(
        id: 'j1',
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
        elevatorAvailable: 'yes',
        parkingAvailable: 'front',
        createdAt: DateTime.now(),
        answers: {
          'power_state': 'none',
          'issue_location': 'living',
          'wiring_ready': 'no',
          'parts_ready': 'yes',
          'high_risk': 'smell_smoke',
          'work_count': 1,
        },
      );

      final rows = JobDisplayFormatter.formatJobDetailRows(job);
      final rendered = rows.map((row) => '${row.label}: ${row.value}').join('\n');

      expect(rendered, contains('Elektrik Durumu: Tamamen yok'));
      expect(rendered, contains('Salon'));
      expect(rendered, contains('Hayır'));
      expect(rendered, contains('Evet'));
      expect(rendered, contains('Koku/duman var'));
      expect(rendered, isNot(contains('power_state_none')));
      expect(rendered, isNot(contains('issue_location_living')));
      expect(rendered, isNot(contains('today')));
      expect(rendered, isNot(contains('morning')));
      expect(rendered, isNot(contains(': yes')));
      expect(rendered, isNot(contains(': no')));
    });
  });
}
