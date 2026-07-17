import '../../models/job_card.dart';
import '../marketplace/job_status_mapper.dart';

/// İş planı alt iş sıralama ve uygunluk — tek kaynak.
class WorkPlanChildOrdering {
  WorkPlanChildOrdering._();

  /// phaseIndex ↑, sequenceIndex ↑, createdAt ↑
  static int compare(JobCard a, JobCard b) {
    final ap = a.phaseIndex;
    final bp = b.phaseIndex;
    if (ap != null && bp != null && ap != bp) return ap.compareTo(bp);
    if (ap != null && bp == null) return -1;
    if (ap == null && bp != null) return 1;

    final as_ = a.sequenceIndex;
    final bs = b.sequenceIndex;
    if (as_ != null && bs != null && as_ != bs) return as_.compareTo(bs);
    if (as_ != null && bs == null) return -1;
    if (as_ == null && bs != null) return 1;

    return a.createdAt.compareTo(b.createdAt);
  }

  static List<JobCard> sorted(List<JobCard> children) {
    final copy = List<JobCard>.from(children);
    copy.sort(compare);
    return copy;
  }

  /// 1 tabanlı görüntüleme; 0 veya eksik → null (gösterme).
  static int? displayPhase(JobCard c) {
    final p = c.phaseIndex;
    if (p == null) return null;
    return p + 1;
  }

  static int? displaySequence(JobCard c) {
    final s = c.sequenceIndex;
    if (s == null) return null;
    return s + 1;
  }

  static String? phaseSequenceLabel(JobCard c) {
    final phase = displayPhase(c);
    final seq = displaySequence(c);
    if (phase == null && seq == null) return null;
    if (phase != null && seq != null) return 'Aşama $phase / Sıra $seq';
    if (phase != null) return 'Aşama $phase';
    return 'Sıra $seq';
  }

  static String displayName(
    JobCard c, {
    Map<String, dynamic>? discoveryReport,
  }) {
    final tradeName = c.requiredTradeName?.trim();
    if (tradeName != null && tradeName.isNotEmpty) return tradeName;

    final tradeKey = c.requiredTradeId?.trim() ?? c.requiredTrade?.trim();
    if (tradeKey != null && tradeKey.isNotEmpty && discoveryReport != null) {
      final selected = discoveryReport['selectedTrades'];
      if (selected is List) {
        for (final item in selected) {
          if (item is! Map) continue;
          final itemKey = item['tradeKey']?.toString();
          if (itemKey != tradeKey &&
              itemKey != c.requiredTrade &&
              item['label']?.toString() != tradeKey) {
            continue;
          }
          final label = item['label']?.toString().trim();
          if (label != null && label.isNotEmpty) return label;
          final cat = item['categoryName']?.toString().trim();
          if (cat != null && cat.isNotEmpty) return cat;
        }
      }
    }
    final name = c.serviceName?.trim().isNotEmpty == true
        ? c.serviceName!.trim()
        : (c.categoryName?.trim().isNotEmpty == true
              ? c.categoryName!.trim()
              : c.category.trim());
    if (name.isNotEmpty) return name;
    return c.title.trim().isNotEmpty ? c.title.trim() : 'İş adımı';
  }

  static bool depsSatisfied(JobCard c, List<JobCard> all) {
    final deps = c.dependencyJobIds ?? const [];
    if (deps.isEmpty) return true;
    final byId = {for (final j in all) j.id: j};
    for (final id in deps) {
      final dep = byId[id];
      if (dep == null) return false;
      if (JobStatusMapper.normalize(dep.firestoreStatus) !=
          JobStatusValue.completed) {
        return false;
      }
    }
    return true;
  }

  static bool isCandidateForApproval(
    JobCard c, {
    List<JobCard> all = const [],
  }) {
    final st = JobStatusMapper.normalize(c.firestoreStatus);
    if (st == JobStatusValue.completed ||
        st == JobStatusValue.cancelled ||
        st == JobStatusValue.customerCancelled) {
      return false;
    }
    if (st == JobStatusValue.readyForOffers &&
        c.customerApprovedForPublishing) {
      return false;
    }
    if (c.customerApprovedForPublishing && c.visibleToNormalProviders) {
      return false;
    }
    if (!depsSatisfied(c, all)) return false;

    if (c.readyForCustomerApproval) return true;
    if (st == JobStatusValue.waitingCustomerPublishApproval) return true;
    if (st == JobStatusValue.draftWaitingCustomerApproval) return true;
    if (st == JobStatusValue.catalogMappingRequired) return true;
    return false;
  }

  /// İlk uygun fazdaki onaylanabilir işler (paralel grup dahil).
  static List<JobCard> firstEligibleGroup(List<JobCard> children) {
    final ordered = sorted(children);
    final candidates = ordered
        .where((c) => isCandidateForApproval(c, all: ordered))
        .toList();
    if (candidates.isEmpty) return const [];

    final first = candidates.first;
    final phase = first.phaseIndex;
    final seq = first.sequenceIndex;

    final samePhase = candidates.where((c) {
      if (phase != null) return c.phaseIndex == phase;
      return c.sequenceIndex == seq;
    }).toList();

    final parallel = samePhase
        .where(
          (c) =>
              c.canStartInParallel && (seq == null || c.sequenceIndex == seq),
        )
        .toList();

    if (parallel.length > 1 && parallel.every((c) => c.canStartInParallel)) {
      return parallel;
    }
    return [first];
  }

  static String? nextOpenJobLabel(
    List<JobCard> children, {
    Map<String, dynamic>? discoveryReport,
  }) {
    final group = firstEligibleGroup(children);
    if (group.isEmpty) return null;
    if (group.length == 1) {
      final c = group.first;
      final seq = displaySequence(c);
      final name = displayName(c, discoveryReport: discoveryReport);
      return seq != null ? '$seq. $name' : name;
    }
    return group
        .map((c) => displayName(c, discoveryReport: discoveryReport))
        .join(', ');
  }

  static String dependencyStatusLabel(JobCard c, List<JobCard> all) {
    final deps = c.dependencyJobIds ?? const [];
    if (deps.isEmpty) return 'Bağımlılık yok';
    if (depsSatisfied(c, all)) return 'Bağımlılıklar tamamlandı';
    final byId = {for (final j in all) j.id: j};
    final pending = deps.where((id) {
      final dep = byId[id];
      if (dep == null) return true;
      return JobStatusMapper.normalize(dep.firestoreStatus) !=
          JobStatusValue.completed;
    }).length;
    return 'Önceki işin tamamlanması bekleniyor ($pending)';
  }

  static Map<String, Object?> debugSummary({
    required JobCard parent,
    required List<JobCard> children,
  }) {
    final ordered = sorted(children);
    final candidates = ordered
        .where((c) => isCandidateForApproval(c, all: ordered))
        .toList();
    final group = firstEligibleGroup(children);
    final readyCount = children.where((c) => c.readyForCustomerApproval).length;
    final publishedCount = children
        .where(
          (c) =>
              c.customerApprovedForPublishing ||
              JobStatusMapper.normalize(c.firestoreStatus) ==
                  JobStatusValue.readyForOffers,
        )
        .length;
    return {
      'parentJobId': parent.id,
      'customerExecutionModel': parent.customerExecutionModel,
      'parentStatus': parent.firestoreStatus,
      'workPlanStatus': parent.workPlanStatus,
      'customerActionRequired': parent.customerActionRequired,
      'customerActionType': parent.customerActionType,
      'totalChildCount': children.length,
      'candidateChildCount': candidates.length,
      'firstEligiblePhase': group.isEmpty ? null : group.first.phaseIndex,
      'firstEligibleSequence': group.isEmpty ? null : group.first.sequenceIndex,
      'eligibleChildIds': group.map((c) => c.id).toList(),
      'readyForCustomerApprovalCount': readyCount,
      'publishedChildCount': publishedCount,
      'rejectionReason': group.isEmpty
          ? (children.isEmpty ? 'no_children' : 'no_eligible_candidate')
          : null,
    };
  }
}
