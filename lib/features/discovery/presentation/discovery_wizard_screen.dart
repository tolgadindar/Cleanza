import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/theme/app_theme.dart';
import '../providers/discovery_provider.dart';
import '../widgets/dynamic_question_widget.dart';
import '../models/discovery_form_model.dart';

import '../../../../screens/offer_screen.dart';

class DiscoveryWizardScreen extends ConsumerStatefulWidget {
  final String categoryId;

  const DiscoveryWizardScreen({
    Key? key,
    required this.categoryId, // Örn: 'plumbing'
  }) : super(key: key);

  @override
  ConsumerState<DiscoveryWizardScreen> createState() =>
      _DiscoveryWizardScreenState();
}

class _DiscoveryWizardScreenState extends ConsumerState<DiscoveryWizardScreen> {
  int _currentQuestionIndex = 0;
  int? _lastStepIndex;

  @override
  void initState() {
    super.initState();
    // Ekran açıldığında formu yükle (her seferinde yeniden yükle)
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // State'i resetle ve formu yeniden yükle
      ref.read(discoveryProvider.notifier).loadForm(widget.categoryId);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Kategori değiştiyse formu yeniden yükle
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final currentState = ref.read(discoveryProvider);
      if (currentState.form == null || currentState.isLoading) {
        ref.read(discoveryProvider.notifier).loadForm(widget.categoryId);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(discoveryProvider);
    final notifier = ref.read(discoveryProvider.notifier);

    if (state.form != null && _lastStepIndex != state.currentStepIndex) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        setState(() {
          _lastStepIndex = state.currentStepIndex;
          _currentQuestionIndex = 0;
        });
      });
    }

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        title: const Text("Hizmet Detayları"),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios),
          onPressed: () {
            if (state.currentStepIndex > 0) {
              notifier.previousStep();
            } else {
              Navigator.pop(context);
            }
          },
        ),
      ),
      body: state.isLoading || state.form == null
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                // İlerleme Çubuğu
                LinearProgressIndicator(
                  value:
                      (state.currentStepIndex + 1) / state.form!.steps.length,
                  backgroundColor: Colors.grey.shade200,
                  valueColor: const AlwaysStoppedAnimation<Color>(
                    AppTheme.primaryOlive,
                  ),
                  minHeight: 6.h,
                ),

                Expanded(
                  child: SingleChildScrollView(
                    padding: EdgeInsets.all(20.w),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Adım Başlığı
                        Text(
                          state.form!.steps[state.currentStepIndex].title,
                          style: TextStyle(
                            fontSize: 24.sp,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.primaryOlive,
                          ),
                        ),
                        if (state
                                .form!
                                .steps[state.currentStepIndex]
                                .description !=
                            null) ...[
                          SizedBox(height: 8.h),
                          Text(
                            state
                                .form!
                                .steps[state.currentStepIndex]
                                .description!,
                            style: TextStyle(
                              fontSize: 14.sp,
                              color: Colors.grey.shade600,
                            ),
                          ),
                        ],

                        SizedBox(height: 32.h),

                        // Soru (tek tek gösterim)
                        Builder(
                          builder: (context) {
                            final currentStep =
                                state.form!.steps[state.currentStepIndex];
                            if (currentStep.questions.isEmpty) {
                              return Text(
                                "Bu adımda soru bulunmuyor.",
                                style: TextStyle(color: AppTheme.textCream),
                              );
                            }

                            final safeIndex = _currentQuestionIndex.clamp(
                              0,
                              currentStep.questions.length - 1,
                            );
                            final question = currentStep.questions[safeIndex];
                            return DynamicQuestionWidget(
                              question: question,
                              currentValue: state.answers[question.id],
                              onAnswerChanged: (val) {
                                notifier.setAnswer(question.id, val);
                              },
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ),

                // Alt Bar (Butonlar)
                Container(
                  padding: EdgeInsets.all(20.w),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withOpacity(0.05),
                        blurRadius: 10,
                        offset: const Offset(0, -5),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      // Geri Butonu
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () {
                            _goToPreviousQuestionOrStep(state, notifier);
                          },
                          style: OutlinedButton.styleFrom(
                            padding: EdgeInsets.symmetric(vertical: 16.h),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12.r),
                            ),
                            side: BorderSide(
                              color: AppTheme.primaryOlive,
                              width: 1.5,
                            ),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                Icons.arrow_back_ios,
                                size: 18.sp,
                                color: AppTheme.primaryOlive,
                              ),
                              SizedBox(width: 8.w),
                              Text(
                                "Geri",
                                style: TextStyle(
                                  fontSize: 16.sp,
                                  fontWeight: FontWeight.w600,
                                  color: AppTheme.primaryOlive,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      SizedBox(width: 12.w),
                      // Devam Et Butonu
                      Expanded(
                        child: ElevatedButton(
                          onPressed: _canProceedCurrentQuestion(state)
                              ? () {
                                  _goToNextQuestionOrStep(state, notifier);
                                }
                              : null, // Dolu değilse disable
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.primaryOlive,
                            padding: EdgeInsets.symmetric(vertical: 16.h),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12.r),
                            ),
                            elevation: 0,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                "Devam Et",
                                style: TextStyle(
                                  fontSize: 16.sp,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                              SizedBox(width: 8.w),
                              Icon(
                                Icons.arrow_forward_ios,
                                size: 18.sp,
                                color: Colors.white,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }

  bool _canProceedCurrentQuestion(DiscoveryState state) {
    final form = state.form;
    if (form == null) return false;
    final currentStep = form.steps[state.currentStepIndex];
    if (currentStep.questions.isEmpty) return true;

    final questionIndex = _currentQuestionIndex.clamp(
      0,
      currentStep.questions.length - 1,
    );
    final question = currentStep.questions[questionIndex];
    
    // TÜM SORULAR ZORUNLU - Cevap verilmeden adım geçilemez
    final answer = state.answers[question.id];
    
    // Çoklu seçim kontrolü (multipleChoice)
    if (question.type == QuestionType.multipleChoice) {
      if (answer == null) return false;
      if (answer is List) return answer.isNotEmpty;
      return answer.toString().isNotEmpty;
    }
    
    // Fotoğraf kontrolü
    if (question.type == QuestionType.photo) {
      if (answer == null) return false;
      if (answer is List) return answer.isNotEmpty;
      return answer.toString().isNotEmpty;
    }
    
    // Text kontrolü - boş string de geçersiz
    if (question.type == QuestionType.text) {
      if (answer == null) return false;
      return answer.toString().trim().isNotEmpty;
    }

    // Diğer tüm tipler için genel kontrol
    return answer != null && answer.toString().isNotEmpty;
  }

  void _goToPreviousQuestionOrStep(
    DiscoveryState state,
    DiscoveryNotifier notifier,
  ) {
    if (state.form == null) return;
    final currentStep = state.form!.steps[state.currentStepIndex];
    
    // Mevcut adımda önceki soru varsa, ona geç
    if (currentStep.questions.isNotEmpty && _currentQuestionIndex > 0) {
      setState(() {
        _currentQuestionIndex--;
      });
      return;
    }

    // Önceki adıma geçmeye çalış
    if (state.currentStepIndex > 0) {
      final currentStepIndex = state.currentStepIndex;
      notifier.previousStep();
      
      // previousStep() senkron çalışır, hemen yeni state'i okuyabiliriz
      final newState = ref.read(discoveryProvider);
      
      if (newState.currentStepIndex == currentStepIndex) {
        // Önceki adım bulunamadı, ekrandan çık
        Navigator.pop(context);
        return;
      }
      
      // Önceki adıma geçildi, o adımın son sorusuna git
      final prevStep = newState.form!.steps[newState.currentStepIndex];
      final lastQuestionIndex = (prevStep.questions.length - 1).clamp(
        0,
        prevStep.questions.length - 1,
      );
      setState(() {
        _lastStepIndex = newState.currentStepIndex;
        _currentQuestionIndex = lastQuestionIndex;
      });
      return;
    }

    // İlk adımdayız, ekrandan çık
    Navigator.pop(context);
  }

  void _goToNextQuestionOrStep(
    DiscoveryState state,
    DiscoveryNotifier notifier,
  ) {
    if (state.form == null) return;
    final currentStep = state.form!.steps[state.currentStepIndex];
    
    // Mevcut adımda daha fazla soru varsa, bir sonraki soruya geç
    if (currentStep.questions.isNotEmpty &&
        _currentQuestionIndex < currentStep.questions.length - 1) {
      setState(() {
        _currentQuestionIndex++;
      });
      return;
    }

    // Mevcut adımın son sorusunu tamamladık, bir sonraki adıma geçmeye çalış
    final currentStepIndex = state.currentStepIndex;
    notifier.nextStep();
    
    // nextStep() senkron çalışır, hemen yeni state'i okuyabiliriz
    final newState = ref.read(discoveryProvider);
    
    // Eğer nextStep() bir sonraki adımı bulamadıysa (currentStepIndex değişmediyse)
    // form tamamlandı demektir. Ancak önce tüm soruların cevaplandığından emin ol.
    if (newState.currentStepIndex == currentStepIndex) {
      final form = newState.form;
      if (form != null) {
        final missing = _findFirstUnansweredQuestion(
          form,
          newState.answers,
        );
        if (missing != null) {
          // Eksik soru varsa o adıma geri dön
          notifier.goToStep(missing.stepIndex);
          setState(() {
            _lastStepIndex = missing.stepIndex;
            _currentQuestionIndex = missing.questionIndex;
          });
          return;
        }
      }

      // Form başlığından servis adını al (örn: "Su Tesisatı Keşif Formu" -> "Su Tesisatı")
      final serviceName = newState.form?.title
              .replaceAll(' Keşif Formu', '')
              .replaceAll(' Formu', '') ??
          widget.categoryId;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => OfferScreen(
            serviceName: serviceName,
            discoveryAnswers: newState.answers,
          ),
        ),
      );
      return;
    }

    // Bir sonraki adıma geçildi, local state'i güncelle
    setState(() {
      _lastStepIndex = newState.currentStepIndex;
      _currentQuestionIndex = 0;
    });
  }

  _MissingQuestion? _findFirstUnansweredQuestion(
    DiscoveryForm form,
    Map<String, dynamic> answers,
  ) {
    for (var stepIndex = 0; stepIndex < form.steps.length; stepIndex++) {
      final step = form.steps[stepIndex];
      if (!_isStepVisible(step, answers)) continue;
      for (var questionIndex = 0;
          questionIndex < step.questions.length;
          questionIndex++) {
        final question = step.questions[questionIndex];
        final answer = answers[question.id];
        if (!_hasValidAnswer(question, answer)) {
          return _MissingQuestion(stepIndex, questionIndex);
        }
      }
    }
    return null;
  }

  bool _hasValidAnswer(DiscoveryQuestion question, dynamic answer) {
    // Bilgi amaçlı sorular için cevap zorunlu değil
    if (question.type == QuestionType.info) return true;

    if (question.type == QuestionType.multipleChoice) {
      if (answer == null) return false;
      if (answer is List) return answer.isNotEmpty;
      return answer.toString().isNotEmpty;
    }

    if (question.type == QuestionType.photo) {
      if (answer == null) return false;
      if (answer is List) return answer.isNotEmpty;
      return answer.toString().isNotEmpty;
    }

    if (question.type == QuestionType.text) {
      if (answer == null) return false;
      return answer.toString().trim().isNotEmpty;
    }

    return answer != null && answer.toString().isNotEmpty;
  }

  bool _isStepVisible(DiscoveryStep step, Map<String, dynamic> answers) {
    if (step.dependsOn == null) return true;
    final dep = step.dependsOn!;
    final givenAnswer = answers[dep.questionId];
    if (givenAnswer == null) return false;
    if (givenAnswer == dep.value) return true;
    if (givenAnswer == 'both' &&
        (dep.value == 'combi' || dep.value == 'climate')) {
      return true;
    }
    if (givenAnswer is List) {
      return givenAnswer.contains(dep.value);
    }
    return false;
  }
}

class _MissingQuestion {
  final int stepIndex;
  final int questionIndex;

  _MissingQuestion(this.stepIndex, this.questionIndex);
}
