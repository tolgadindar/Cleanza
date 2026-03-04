import '../models/job_card.dart';
import '../models/user_model.dart';
import 'matching_service.dart';

/// Usta kabul/red ve sıradaki ustaya düşme akışı için basit servis stubları.
/// Not: Gerçek zamanlı garanti için backend (Cloud Functions + Firestore) önerilir.
class AssignmentService {
  final MatchingService _matchingService = const MatchingService();

  /// Sıradaki ustaları skor sırasına göre döner.
  List<UserModel> rankProviders(List<UserModel> providers, JobCard job) {
    return _matchingService.sortProviders(providers, job);
  }

  /// Kabul/red sonucunu işler (sıradaki ustaya geçiş için stub).
  Future<void> handleProviderDecision({
    required String jobId,
    required String providerId,
    required bool accepted,
  }) async {
    // TODO: Persist provider decision to Firestore and trigger next provider if rejected/timeouts.
  }

  /// Zaman aşımı tetikleyicisi (10 dk) - client-side stub
  Future<void> handleAcceptTimeout(String jobId) async {
    // TODO: Server-side scheduled function to move to next provider after timeout.
  }
}

