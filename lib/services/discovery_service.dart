import '../models/job_card.dart';

enum DiscoveryType { 
  ucretsizOnInceleme, // Foto/video ile ücretsiz ön inceleme
  yerindeKesif // Ücretli yerinde keşif
}

/// Keşif motoru: basit kurallar
/// - Ücretli yerinde keşif: yenileme/proje veya kırma/riskli etiket varsa
/// - Foto/video yeterli (ücretsiz ön inceleme): arıza/onarım/montaj ve risk yoksa
class DiscoveryService {
  const DiscoveryService();

  DiscoveryType recommend(JobCard job) {
    final isHighRisk = job.riskTags.any((r) =>
        r == 'kirmaGerekir' ||
        r == 'altKataSu' ||
        r == 'elektrikCarpmaRiski');

    if (job.jobType == JobType.yenileme ||
        job.jobType == JobType.proje ||
        isHighRisk) {
      return DiscoveryType.yerindeKesif;
    }
    return DiscoveryType.ucretsizOnInceleme;
  }

  String label(DiscoveryType type) {
    switch (type) {
      case DiscoveryType.ucretsizOnInceleme:
        return "Foto/video ile ücretsiz ön inceleme";
      case DiscoveryType.yerindeKesif:
        return "Yerinde keşif (ücretli)";
    }
  }
}

