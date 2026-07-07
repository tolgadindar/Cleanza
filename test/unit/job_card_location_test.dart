import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/models/job_card.dart';

void main() {
  group('JobCard.formatJobLocationParts', () {
    test('builds Mahalle, İlçe, İl when all parts exist', () {
      expect(
        JobCard.formatJobLocationParts(
          city: 'İzmir',
          district: 'Konak',
          neighborhood: 'Murat',
        ),
        'Murat, Konak, İzmir',
      );
    });

    test('builds İlçe, İl when neighborhood missing', () {
      expect(
        JobCard.formatJobLocationParts(city: 'İzmir', district: 'Konak'),
        'Konak, İzmir',
      );
    });

    test('builds İl when only city exists', () {
      expect(
        JobCard.formatJobLocationParts(city: 'İzmir'),
        'İzmir',
      );
    });

    test('returns Konum belirtilmedi when all parts missing', () {
      expect(
        JobCard.formatJobLocationParts(),
        JobCard.unspecifiedLocationText,
      );
    });
  });

  group('JobCard.formatJobLocation', () {
    test('derives location from city/district/neighborhood fields', () {
      final job = JobCard(
        id: 'job-1',
        customerId: 'customer-1',
        title: 'Test',
        description: 'Test',
        category: 'Elektrik',
        location: '',
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Murat',
        createdAt: DateTime(2024),
      );

      expect(JobCard.formatJobLocation(job), 'Murat, Konak, İzmir');
    });
  });
}
