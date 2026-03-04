import '../models/job_card.dart';

/// SLA/Zamanlayıcı stubları (MVP)
/// Not: Gerçek zamanlayıcılar için backend (Cloud Functions) veya foreground service gerekir.
class SlaService {
  const SlaService();

  /// Lead oluşturulduktan sonra 5 dk içinde dönüş alarmı
  Future<void> scheduleLeadResponseAlarm(JobCard job) async {
    // TODO: Implement push/notification scheduling (backend önerilir)
  }

  /// Usta kabul için 10 dk zaman aşımı
  Future<void> scheduleProviderAcceptTimeout(JobCard job) async {
    // TODO: Implement server-side timeout and auto-assign next provider
  }

  /// İş başladı → 2 saat içinde foto talebi
  Future<void> scheduleWorkInProgressCheck(JobCard job) async {
    // TODO: Implement reminder to upload progress photos
  }

  /// İş bitiş → müşteri onayı zorunlu
  Future<void> scheduleCompletionApproval(JobCard job) async {
    // TODO: Implement completion approval reminder
  }
}

