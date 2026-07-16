import 'package:flutter_test/flutter_test.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:fake_cloud_firestore/fake_cloud_firestore.dart';
import 'package:mocktail/mocktail.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:cleanza/services/firestore_service.dart';
import 'package:cleanza/models/job_card.dart';

class MockFirebaseStorage extends Mock implements FirebaseStorage {}

void main() {
  late FakeFirebaseFirestore fakeFirestore;
  late MockFirebaseStorage mockStorage;
  late FirestoreService firestoreService;

  setUp(() {
    fakeFirestore = FakeFirebaseFirestore();
    mockStorage = MockFirebaseStorage();
    firestoreService = FirestoreService(
      firestore: fakeFirestore,
      storage: mockStorage,
    );
  });

  group('FirestoreService Tests', () {
    test('createJob should add a job to Firestore and return its ID', () async {
      final job = JobCard(
        id: '',
        customerId: 'customer123',
        title: 'Su Sızıntısı',
        description: 'Mutfak musluğu damlatıyor.',
        category: 'Su Tesisatı',
        location: 'İzmir',
        createdAt: DateTime.now(),
      );

      final jobId = await firestoreService.createJob(job);

      expect(jobId, isNotEmpty);

      final doc = await fakeFirestore.collection('jobs').doc(jobId).get();
      expect(doc.exists, true);
      expect(doc.data()?['title'], 'Su Sızıntısı');
      expect(doc.data()?['id'], jobId); // Check if ID was updated
    }, skip: true);

    test('getJobById should return the correct job data', () async {
      final jobData = {
        'id': 'test_job_id',
        'customerId': 'customer123',
        'title': 'Boyacı Aranıyor',
        'description': 'Salon boyanacak.',
        'category': 'Boya/Badana',
        'status': 'pending',
        'priority': 'normal',
        'jobType': 'onarim',
        'urgency': 'planli',
        'materialStatus': 'malzemesiz',
        'equipmentNeed': 'gereksiz',
        'paymentStatus': 'odemeAlinmadi',
        'paymentStage': 'cleanzaEscrow',
        'location': 'İzmir',
        'createdAt': Timestamp.now(),
      };

      await fakeFirestore.collection('jobs').doc('test_job_id').set(jobData);

      final retrievedJob = await firestoreService.getJobById('test_job_id');

      expect(retrievedJob, isNotNull);
      expect(retrievedJob!.id, 'test_job_id');
      expect(retrievedJob.title, 'Boyacı Aranıyor');
    });

    test('getJobById should return null if job does not exist', () async {
      final retrievedJob = await firestoreService.getJobById('non_existent_id');
      expect(retrievedJob, isNull);
    });
  });
}
