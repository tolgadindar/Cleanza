import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';
import 'package:cleanza/core/marketplace/provider_job_matcher.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';

JobCard _openJob({String status = 'waiting_offers'}) {
  return JobCard(
    id: 'job-1',
    customerId: 'customer-1',
    title: 'Elektrik',
    description: 'Açıklama yeterince uzun metin',
    category: 'Elektrik',
    location: 'Alsancak, Konak, İzmir',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    createdAt: DateTime.now(),
    firestoreStatus: status,
  );
}

UserModel _provider() {
  return UserModel(
    uid: 'provider-1',
    email: 'provider@test.com',
    userType: 'provider',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    city: 'İzmir',
    district: 'Konak',
    serviceCategories: const ['Elektrik'],
  );
}

void main() {
  group('ProviderJobMatcher', () {
    test('provider listing hides cancelled jobs', () {
      final provider = _provider();
      final jobs = [_openJob(), _openJob(status: JobLifecycleStatus.cancelled)];

      final visible = ProviderJobMatcher.filterVisibleJobs(
        provider: provider,
        rawJobs: jobs,
      );

      expect(visible.length, 1);
      expect(visible.first.firestoreStatus, JobLifecycleStatus.waitingOffers);
    });

    group('browse feed (every usta sees every open job in their city)', () {
      JobCard job({
        required String id,
        String category = 'Elektrik',
        String city = 'İzmir',
        String district = 'Konak',
        String status = 'waiting_offers',
      }) {
        return JobCard(
          id: id,
          customerId: 'customer-1',
          title: category,
          description: 'Açıklama yeterince uzun metin',
          category: category,
          location: '$district, $city',
          city: city,
          district: district,
          createdAt: DateTime.now(),
          firestoreStatus: status,
        );
      }

      test('own-area job is flagged and listed first', () {
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: _provider(),
          rawJobs: [
            job(id: 'other', category: 'Temizlik'),
            job(id: 'own'),
          ],
        );
        expect(feed.jobs.map((j) => j.id).toList(), ['own', 'other']);
        expect(feed.ownAreaJobIds, {'own'});
      });

      test('other category in the same city is listed but not own-area', () {
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: _provider(),
          rawJobs: [job(id: 'plumbing', category: 'Su Tesisatı')],
        );
        expect(feed.jobs.length, 1);
        expect(feed.ownAreaJobIds, isEmpty);
      });

      test('same category in another district is listed but not own-area', () {
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: _provider(),
          rawJobs: [job(id: 'bornova', district: 'Bornova')],
        );
        expect(feed.jobs.length, 1);
        expect(feed.ownAreaJobIds, isEmpty);
      });

      test('jobs in another city stay hidden', () {
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: _provider(),
          rawJobs: [job(id: 'ankara', city: 'Ankara', district: 'Çankaya')],
        );
        expect(feed.jobs, isEmpty);
      });

      test('cancelled jobs stay hidden even when browsing', () {
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: _provider(),
          rawJobs: [
            job(
              id: 'gone',
              category: 'Temizlik',
              status: JobLifecycleStatus.cancelled,
            ),
          ],
        );
        expect(feed.jobs, isEmpty);
      });

      test('an unapproved provider browses nothing', () {
        final unapproved = UserModel(
          uid: 'provider-2',
          email: 'p2@test.com',
          userType: 'provider',
          createdAt: DateTime(2024),
          isProvider: true,
          providerStatus: 'pending_review',
          city: 'İzmir',
          district: 'Konak',
          serviceCategories: const ['Elektrik'],
        );
        final feed = ProviderJobMatcher.filterBrowsableJobs(
          provider: unapproved,
          rawJobs: [job(id: 'a')],
        );
        expect(feed.jobs, isEmpty);
      });

      test(
        'strict visibility (bidding) is unchanged: other category is not visible',
        () {
          final strict = ProviderJobMatcher.filterVisibleJobs(
            provider: _provider(),
            rawJobs: [job(id: 'plumbing', category: 'Su Tesisatı')],
          );
          expect(strict, isEmpty);
        },
      );
    });

    group('pending-usta preview (registered, not yet approved)', () {
      UserModel pendingUsta({String city = 'İzmir'}) => UserModel(
        uid: 'pending-1',
        email: 'pending@test.com',
        userType: 'provider',
        createdAt: DateTime(2024),
        isProvider: true,
        providerStatus: 'pending_review',
        city: city,
        district: 'Konak',
        serviceCategories: const ['Elektrik'],
      );

      JobCard openJob(
        String id, {
        String city = 'İzmir',
        String status = 'waiting_offers',
        String customerId = 'customer-1',
      }) => JobCard(
        id: id,
        customerId: customerId,
        title: 'Elektrik',
        description: 'Açıklama yeterince uzun metin',
        category: 'Elektrik',
        location: 'Konak, $city',
        city: city,
        district: 'Konak',
        createdAt: DateTime.now(),
        firestoreStatus: status,
      );

      test('sees open jobs in their own city, newest first', () {
        final preview = ProviderJobMatcher.previewJobsForPendingProvider(
          provider: pendingUsta(),
          rawJobs: [openJob('a'), openJob('b')],
        );
        expect(preview.map((j) => j.id).toSet(), {'a', 'b'});
      });

      test('other city, cancelled and own jobs are not shown', () {
        final preview = ProviderJobMatcher.previewJobsForPendingProvider(
          provider: pendingUsta(),
          rawJobs: [
            openJob('ankara', city: 'Ankara'),
            openJob('gone', status: JobLifecycleStatus.cancelled),
            openJob('mine', customerId: 'pending-1'),
          ],
        );
        expect(preview, isEmpty);
      });

      test('an approved provider gets no preview (they use the real feed)', () {
        final preview = ProviderJobMatcher.previewJobsForPendingProvider(
          provider: _provider(),
          rawJobs: [openJob('a')],
        );
        expect(preview, isEmpty);
      });

      test('a usta without a city sees nothing rather than every job', () {
        final noCity = UserModel(
          uid: 'pending-2',
          email: 'nocity@test.com',
          userType: 'provider',
          createdAt: DateTime(2024),
          isProvider: true,
          providerStatus: 'pending_review',
        );
        final preview = ProviderJobMatcher.previewJobsForPendingProvider(
          provider: noCity,
          rawJobs: [openJob('a')],
        );
        expect(preview, isEmpty);
      });

      test(
        'the preview never grants bidding: strict visibility stays closed',
        () {
          final strict = ProviderJobMatcher.filterVisibleJobs(
            provider: pendingUsta(),
            rawJobs: [openJob('a')],
          );
          expect(strict, isEmpty);
        },
      );
    });

    test('isVisibleInActiveProviderListings excludes cancelled jobs', () {
      expect(
        JobStatusMapper.isVisibleInActiveProviderListings(
          _openJob(status: JobLifecycleStatus.cancelled),
        ),
        isFalse,
      );
      expect(
        JobStatusMapper.isVisibleInActiveProviderListings(_openJob()),
        isTrue,
      );
    });
  });
}
