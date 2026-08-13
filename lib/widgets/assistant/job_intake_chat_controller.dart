import 'package:flutter/foundation.dart';

import '../../features/job_create/job_intake_state.dart';
import '../../features/job_create/models/job_intake_models.dart';

enum ChatBubbleAuthor { assistant, customer }

class ChatBubble {
  const ChatBubble({required this.author, required this.text});
  final ChatBubbleAuthor author;
  final String text;
}

/// Cleanza Rehber'in kategori bazlı, tek soru - tek cevap iş talebi
/// oluşturma akışını yönetir. Var olan [JobIntakeState]/[JobIntakeCategoryConfig]
/// soru şemasını yeniden kullanır — kategoriye özel ayrı bir soru seti
/// icat etmez (bkz. DO_NOT_DUPLICATE.md).
///
/// Kategori + hizmet türü + "Ustanın bilmesi gerekenler" sorularını burada
/// sohbet biçiminde topladıktan sonra, adres/zamanlama/medya/özet/gönderim
/// adımları için [state] hazır biçimde `JobIntakeWizardScreen`'e devredilir
/// — o ekranın zaten kanıtlanmış gönderim/keşif/telefon doğrulama mantığı
/// burada yeniden yazılmaz.
class JobIntakeChatController extends ChangeNotifier {
  JobIntakeState? state;
  final List<ChatBubble> transcript = [];

  bool get hasCategory => state != null;

  void selectCategory(JobIntakeCategoryConfig config) {
    state = JobIntakeState(categoryConfig: config);
    transcript.add(
      ChatBubble(author: ChatBubbleAuthor.assistant, text: 'Hangi hizmete ihtiyacınız var?'),
    );
    transcript.add(
      ChatBubble(author: ChatBubbleAuthor.customer, text: config.label),
    );
    notifyListeners();
  }

  bool get needsServiceType {
    final s = state;
    if (s == null) return false;
    return (s.selectedServiceType ?? '').trim().isEmpty;
  }

  void selectServiceType(String type) {
    final s = state;
    if (s == null) return;
    s.selectedServiceType = type;
    transcript.add(
      const ChatBubble(
        author: ChatBubbleAuthor.assistant,
        text: 'Tam olarak ne yapılacak?',
      ),
    );
    transcript.add(ChatBubble(author: ChatBubbleAuthor.customer, text: type));
    notifyListeners();
  }

  bool _isEmptyAnswer(dynamic v) {
    if (v == null) return true;
    if (v is String) return v.trim().isEmpty;
    if (v is List) return v.isEmpty;
    return false;
  }

  /// Kategorinin "Ustanın bilmesi gerekenler" sorularından henüz
  /// yanıtlanmamış ilk olanı. Pest control gibi cevaba göre görünürlüğü
  /// değişen sorular için her çağrıda yeniden hesaplanır.
  IntakeQuestion? get currentQuestion {
    final s = state;
    if (s == null || needsServiceType) return null;
    for (final step in s.steps) {
      if (step.kind != WizardStepKind.detailsChunk) continue;
      for (final q in s.visibleQuestionsForStep(step)) {
        if (_isEmptyAnswer(s.answers[q.id])) return q;
      }
    }
    return null;
  }

  bool get isReadyForHandoff =>
      state != null && !needsServiceType && currentQuestion == null;

  String _describeAnswer(IntakeQuestion q, dynamic value) {
    if (value is List) {
      return value
          .map((id) => q.options.firstWhere(
                (o) => o.id == id,
                orElse: () => IntakeOption(id: id.toString(), label: id.toString()),
              ).label)
          .join(', ');
    }
    if (q.type == IntakeQuestionType.singleChoice ||
        q.type == IntakeQuestionType.yesNo) {
      final match = q.options.firstWhere(
        (o) => o.id == value,
        orElse: () => IntakeOption(id: value.toString(), label: value.toString()),
      );
      return match.label;
    }
    return value.toString();
  }

  void answerCurrent(dynamic value) {
    final q = currentQuestion;
    final s = state;
    if (q == null || s == null) return;
    s.answers[q.id] = value;
    transcript.add(ChatBubble(author: ChatBubbleAuthor.assistant, text: q.label));
    transcript.add(
      ChatBubble(
        author: ChatBubbleAuthor.customer,
        text: _describeAnswer(q, value),
      ),
    );
    notifyListeners();
  }

  void reset() {
    state = null;
    transcript.clear();
    notifyListeners();
  }
}
