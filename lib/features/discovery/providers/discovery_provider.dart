import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/discovery_form_model.dart';
import '../models/mock_discovery_data.dart';
import '../../../services/firestore_service.dart';
import '../../auth/controller/firestore_provider.dart';

// State Sınıfı
class DiscoveryState {
  final DiscoveryForm? form;
  final int currentStepIndex;
  final Map<String, dynamic> answers; // { "question_id": "answer_value" }
  final bool isLoading;

  DiscoveryState({
    this.form,
    this.currentStepIndex = 0,
    this.answers = const {},
    this.isLoading = false,
  });

  DiscoveryState copyWith({
    DiscoveryForm? form,
    int? currentStepIndex,
    Map<String, dynamic>? answers,
    bool? isLoading,
  }) {
    return DiscoveryState(
      form: form ?? this.form,
      currentStepIndex: currentStepIndex ?? this.currentStepIndex,
      answers: answers ?? this.answers,
      isLoading: isLoading ?? this.isLoading,
    );
  }
}

// Notifier
class DiscoveryNotifier extends StateNotifier<DiscoveryState> {
  final FirestoreService _firestoreService;

  DiscoveryNotifier(this._firestoreService) : super(DiscoveryState());

  // Formu Yükle
  Future<void> loadForm(String categoryId) async {
    debugPrint('🔄 Discovery Form yükleniyor: $categoryId');
    state = state.copyWith(isLoading: true);

    try {
      // 1. Önce Firestore'dan çekmeyi dene
      // 1. Önce Firestore'dan çekmeyi dene
      // final formData = await _firestoreService.getDiscoveryForm(categoryId);
      final Map<String, dynamic>? formData =
          null; // Firestore verisi yerine Mock kullan (Label hatası için)

      DiscoveryForm? form;
      if (formData != null) {
        form = DiscoveryForm.fromJson(formData);
      } else {
        // 2. Bulunamazsa Mock Data kullan (Fallback)
        // DİKKAT: ServiceDetailScreen'den gelen spesifik ID'leri kontrol et
        if (categoryId == 'plumbing') {
          form = MockDiscoveryData.getPlumbingForm();
          debugPrint(
            '✅ Su Tesisatı formu yüklendi (${form.steps.length} adım)',
          );
        } else if (categoryId == 'cleaning') {
          form = MockDiscoveryData.getCleaningForm();
        } else if (categoryId == 'painting') {
          form = MockDiscoveryData.getPaintingForm();
        } else if (categoryId == 'electric') {
          form = MockDiscoveryData.getElectricForm();
        } else if (categoryId == 'renovation') {
          form = MockDiscoveryData.getRenovationForm();
        } else if (categoryId == 'moving') {
          form = MockDiscoveryData.getMovingForm();
        } else if (categoryId == 'pest_control') {
          form = MockDiscoveryData.getPestControlForm();
        } else if (categoryId == 'combi_heating') {
          form = MockDiscoveryData.getCombiHeatingForm();
        } else if (categoryId == 'drain_opening') {
          form = MockDiscoveryData.getDrainOpeningForm();
        } else if (categoryId == 'door_window') {
          form = MockDiscoveryData.getDoorWindowForm();
        } else if (categoryId == 'installation') {
          form = MockDiscoveryData.getInstallationForm();
        } else if (categoryId == 'beyaz_esya') {
          form = MockDiscoveryData.getWhiteGoodsForm();
        } else if (categoryId == 'peyzaj') {
          form = MockDiscoveryData.getLandscapeForm();
        } else {
          form = MockDiscoveryData.getGenericForm();
        }
      }

      state = state.copyWith(
        form: form,
        isLoading: false,
        currentStepIndex: 0,
        answers: {},
      );
    } catch (e) {
      // Hata durumunda mock data ile devam et veya hata göster
      debugPrint("Discovery form error: $e");

      // Fallback
      if (categoryId == 'plumbing') {
        state = state.copyWith(
          form: MockDiscoveryData.getPlumbingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'cleaning') {
        state = state.copyWith(
          form: MockDiscoveryData.getCleaningForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'painting') {
        state = state.copyWith(
          form: MockDiscoveryData.getPaintingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'electric') {
        state = state.copyWith(
          form: MockDiscoveryData.getElectricForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'renovation') {
        state = state.copyWith(
          form: MockDiscoveryData.getRenovationForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'moving') {
        state = state.copyWith(
          form: MockDiscoveryData.getMovingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'pest_control') {
        state = state.copyWith(
          form: MockDiscoveryData.getPestControlForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'combi_heating') {
        state = state.copyWith(
          form: MockDiscoveryData.getCombiHeatingForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'drain_opening') {
        state = state.copyWith(
          form: MockDiscoveryData.getDrainOpeningForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'door_window') {
        state = state.copyWith(
          form: MockDiscoveryData.getDoorWindowForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'installation') {
        state = state.copyWith(
          form: MockDiscoveryData.getInstallationForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'beyaz_esya') {
        state = state.copyWith(
          form: MockDiscoveryData.getWhiteGoodsForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else if (categoryId == 'peyzaj') {
        state = state.copyWith(
          form: MockDiscoveryData.getLandscapeForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      } else {
        // Hiçbir kategoriye uymuyorsa GENEL formu getir
        state = state.copyWith(
          form: MockDiscoveryData.getGenericForm(),
          isLoading: false,
          currentStepIndex: 0,
          answers: {},
        );
      }
    }
  }

  // Cevabı Kaydet
  void setAnswer(String questionId, dynamic value) {
    final newAnswers = Map<String, dynamic>.from(state.answers);
    newAnswers[questionId] = value;
    state = state.copyWith(answers: newAnswers);
  }

  // Belirli bir adıma git (görünürlük kontrolü dışarıda yapılmalı)
  void goToStep(int index) {
    if (state.form == null) return;
    if (index < 0 || index >= state.form!.steps.length) return;
    state = state.copyWith(currentStepIndex: index);
  }

  // İleri git (Koşullu mantığı kontrol eder)
  void nextStep() {
    if (state.form == null) return;

    int nextIndex = state.currentStepIndex + 1;

    // Sıradaki adıma geçilebilir mi? (depends_on kontrolü)
    while (nextIndex < state.form!.steps.length) {
      final step = state.form!.steps[nextIndex];

      if (_isStepVisible(step)) {
        // Görüntülenebilir bir adım bulduk
        state = state.copyWith(currentStepIndex: nextIndex);
        return;
      }

      // Bu adım atlanmalı, bir sonrakine bak
      nextIndex++;
    }
  }

  // Geri git
  void previousStep() {
    if (state.form == null || state.currentStepIndex <= 0) return;

    int prevIndex = state.currentStepIndex - 1;

    while (prevIndex >= 0) {
      final step = state.form!.steps[prevIndex];
      if (_isStepVisible(step)) {
        state = state.copyWith(currentStepIndex: prevIndex);
        return;
      }
      prevIndex--;
    }
  }

  // Bir adımın gösterilip gösterilmeyeceğini belirleyen mantık
  bool _isStepVisible(DiscoveryStep step) {
    if (step.dependsOn == null) return true; // Koşul yoksa göster
    final dep = step.dependsOn!;
    final questionId = dep.questionId;
    final givenAnswer = state.answers[questionId];
    if (givenAnswer == null) return false;
    
    // Direkt eşleşme
    if (givenAnswer == dep.value) return true;
    
    // "both" seçildiğinde hem "combi" hem "climate" adımlarını göster
    // (Kombi & Klima formundaki özel durum)
    if (givenAnswer == 'both' && (dep.value == 'combi' || dep.value == 'climate')) {
      return true;
    }
    
    // Çoklu seçim cevaplarını kontrol et (List içinde değer var mı?)
    if (givenAnswer is List) {
      if (givenAnswer.contains(dep.value)) return true;
    }
    
    return false;
  }

  // Mevcut adımdaki zorunlu sorular cevaplandı mı?
  bool get canProceed {
    if (state.form == null) return false;
    final currentStep = state.form!.steps[state.currentStepIndex];

    for (var question in currentStep.questions) {
      if (question.isRequired) {
        final answer = state.answers[question.id];

        // Çoklu seçim için özel kontrol
        if (question.type == QuestionType.multipleChoice) {
          if (answer == null ||
              (answer is List && answer.isEmpty) ||
              (answer is String && answer.isEmpty)) {
            return false;
          }
        } else {
          // Tek seçim veya diğer tipler için genel kontrol
          if (answer == null || answer.toString().isEmpty) {
            return false;
          }
        }
      }
    }
    return true;
  }
}

final discoveryProvider =
    StateNotifierProvider<DiscoveryNotifier, DiscoveryState>((ref) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return DiscoveryNotifier(firestoreService);
    });
