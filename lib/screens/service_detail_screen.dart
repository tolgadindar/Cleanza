import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart'; // Riverpod eklendi
import '../core/theme/app_theme.dart';
import '../core/constants/app_constants.dart';
import '../core/constants/service_type_fallbacks.dart';
import '../core/layout/customer_flow_layout.dart';
import 'offer_screen.dart';
import '../features/discovery/providers/discovery_provider.dart'; // Provider import
import '../features/discovery/models/discovery_form_model.dart'; // Model import for extension methods
import '../features/discovery/widgets/dynamic_question_widget.dart'; // Widget import

class ServiceDetailScreen extends ConsumerStatefulWidget {
  // ConsumerStatefulWidget oldu
  final String serviceName; // Örn: Su Tesisatı

  const ServiceDetailScreen({super.key, required this.serviceName});

  @override
  ConsumerState<ServiceDetailScreen> createState() =>
      _ServiceDetailScreenState();
}

class _ServiceDetailScreenState extends ConsumerState<ServiceDetailScreen> {
  // --- STATE DEĞİŞKENLERİ ---
  String? _selectedJobType;
  String? _selectedServiceType;
  String _selectedDate = AppConstants.dateOptions.first;
  DateTime? _customSelectedDate;
  bool _materialIncluded = false;
  int _currentQuestionIndex = 0;
  int? _lastStepIndex;

  // İş türü seçenekleri
  final List<String> _subServices = AppConstants.defaultSubServices;

  // Kategori ID'sini (Slug) servis adına göre belirle
  String get _categoryId {
    final name = widget.serviceName.toLowerCase();

    // 1. Bilinen statik eşleşmeleri kontrol et (Daha spesifik kontrol)
    if (name.contains('gider') ||
        name.contains('tıkanıklık') ||
        name.contains('kanal') ||
        name.contains('rögar') ||
        name.contains('logar'))
      return 'drain_opening';
    if (name.contains('beyaz') ||
        name.contains('buzdolabı') ||
        name.contains('çamaşır') ||
        name.contains('bulasik') ||
        name.contains('bulaşık') ||
        name.contains('kurutma') ||
        name.contains('ocak') ||
        name.contains('fırın'))
      return 'beyaz_esya';
    if (name.contains('peyzaj') ||
        name.contains('bahçe') ||
        name.contains('cim') ||
        name.contains('çim'))
      return 'peyzaj';
    if (name.contains('su tesis') ||
        name.contains('sıhhi') ||
        name.contains('musluk') ||
        name.contains('klozet'))
      return 'plumbing';
    if (name.contains('temiz')) return 'cleaning';
    if (name.contains('boya')) return 'painting';
    if (name.contains('tadilat') ||
        name.contains('yenileme') ||
        name.contains('seramik') ||
        name.contains('fayans'))
      return 'renovation';
    if (name.contains('elektrik') ||
        name.contains('avize') ||
        name.contains('priz') ||
        name.contains('sigorta'))
      return 'electric';
    if (name.contains('nakliye') ||
        name.contains('nakliyat') ||
        name.contains('taşıma') ||
        name.contains('evden eve'))
      return 'moving';
    if (name.contains('ilaçlama') ||
        name.contains('böcek') ||
        name.contains('haşere'))
      return 'pest_control';
    if (name.contains('kapı') ||
        name.contains('pencere') ||
        name.contains('cam balkon') ||
        name.contains('pvc') ||
        name.contains('çerçeve') ||
        name.contains('menteşe'))
      return 'door_window';
    if (name.contains('montaj') ||
        name.contains('kurulum') ||
        name.contains('mobilya montaj') ||
        name.contains('beyaz eşya montaj'))
      return 'installation';
    if (name.contains('kombi') ||
        name.contains('petek') ||
        name.contains('kalorifer') ||
        name.contains('doğalgaz'))
      return 'combi_heating';

    // 2. Bilinmeyen bir kategori ise otomatik slug oluştur (örn: "Bahçe Bakımı" -> "bahce_bakimi")
    // Bu sayede admin panelinden yeni bir kategori eklendiğinde (örn id: bahce_bakimi)
    // uygulama bunu otomatik olarak bulacak.
    return _generateSlug(name);
  }

  // Basit Slug Oluşturucu (Türkçe karakter desteği ile)
  String _generateSlug(String text) {
    var slug = text.trim().toLowerCase();
    slug = slug
        .replaceAll('ı', 'i')
        .replaceAll('ğ', 'g')
        .replaceAll('ü', 'u')
        .replaceAll('ş', 's')
        .replaceAll('ö', 'o')
        .replaceAll('ç', 'c')
        .replaceAll(' ', '_');

    // Sadece a-z, 0-9 ve _ karakterlerini bırak
    slug = slug.replaceAll(RegExp(r'[^a-z0-9_]'), '');
    return slug;
  }

  // Keşif modülü aktif mi?
  // ARTIK HEP TRUE (Çünkü tüm kategoriler dinamik altyapıya geçti)
  // Form bulunamazsa DiscoveryProvider boş döner ve ekran yine handle eder.
  bool get _isDiscoveryEnabled => true;

  @override
  void initState() {
    super.initState();
    // Her durumda formu yüklemeyi dene
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(discoveryProvider.notifier).loadForm(_categoryId);
    });
  }

  @override
  Widget build(BuildContext context) {
    final Color bg = AppTheme.backgroundOlive;
    final Color surface = AppTheme.surfaceOlive;
    final Color primary = AppTheme.accentMustard;
    final Color text = AppTheme.textCream;
    final Color softText = AppTheme.textCream.withOpacity(0.8);

    // Discovery State
    final discoveryState = ref.watch(discoveryProvider);
    final discoveryNotifier = ref.read(discoveryProvider.notifier);
    final bool showDiscoveryForm =
        _isDiscoveryEnabled &&
        !discoveryState.isLoading &&
        discoveryState.form != null;

    if (showDiscoveryForm &&
        _lastStepIndex != discoveryState.currentStepIndex) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        setState(() {
          _lastStepIndex = discoveryState.currentStepIndex;
          _currentQuestionIndex = 0;
        });
      });
    }

    return Scaffold(
      backgroundColor: bg,

      // --- APP BAR ---
      appBar: AppBar(
        backgroundColor: bg,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(
            Icons.arrow_back_ios_new_rounded,
            color: AppTheme.textCream,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          widget.serviceName,
          style: TextStyle(color: text, fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
      ),

      // --- İÇERİK ---
      body: CustomerFlowContent(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. İlerleme Çubuğu (Dinamik)
            if (showDiscoveryForm)
              Padding(
                padding: EdgeInsets.only(bottom: 24.h),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: List.generate(
                        discoveryState.form!.steps.length,
                        (index) {
                          final isActive =
                              index <= discoveryState.currentStepIndex;
                          return Expanded(
                            child: Container(
                              height: 4,
                              color: isActive
                                  ? primary
                                  : surface.withOpacity(0.5),
                              margin: EdgeInsets.only(
                                right:
                                    index <
                                        discoveryState.form!.steps.length - 1
                                    ? 4
                                    : 0,
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      "Adım ${discoveryState.currentStepIndex + 1}: ${discoveryState.form!.steps[discoveryState.currentStepIndex].title}",
                      style: TextStyle(color: softText, fontSize: 12),
                    ),
                  ],
                ),
              )
            else ...[
              // Eski statik bar
              Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 4,
                      color: primary,
                      margin: const EdgeInsets.only(right: 4),
                    ),
                  ),
                  Expanded(
                    child: Container(
                      height: 4,
                      color: surface,
                      margin: const EdgeInsets.only(right: 4),
                    ),
                  ),
                  Expanded(child: Container(height: 4, color: surface)),
                ],
              ),
              SizedBox(height: 8.h),
              Text(
                "Adım 1: Detaylar",
                style: TextStyle(color: softText, fontSize: 12),
              ),
            ],

            SizedBox(height: 16.h),

            // 2. İş Türü Seçimi (Chips) - SADECE İLK ADIMDA GÖSTER (Opsiyonel: Veya hep göster)
            // Kullanıcı deneyimi açısından: Keşif formunun ilk adımı genellikle ne yapılacağını sorar.
            // Eğer keşif formu varsa, bu statik alanı gizleyip formdan gelen soruları kullanabiliriz.
            // Veya bu alanı "Genel Kategori" olarak tutup detayları alta ekleyebiliriz.
            // Kullanıcının isteği: "İş Türü nedir'in altında görelim" dediği için bunu koruyorum.
            if (!_isDiscoveryEnabled) ...[
              Text("İşin Türü Nedir?", style: _headerStyle(text)),
              SizedBox(height: 16.h),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: _subServices.map((subService) {
                  final isSelected = _selectedJobType == subService;
                  return ChoiceChip(
                    label: Text(subService),
                    labelStyle: TextStyle(
                      color: isSelected ? AppTheme.backgroundOlive : text,
                      fontWeight: FontWeight.w600,
                    ),
                    selected: isSelected,
                    selectedColor: primary,
                    backgroundColor: surface,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                      side: BorderSide(
                        color: isSelected ? primary : Colors.transparent,
                      ),
                    ),
                    onSelected: (selected) {
                      setState(() {
                        _selectedJobType = selected ? subService : null;
                      });
                    },
                  );
                }).toList(),
              ),
              SizedBox(height: 32.h),
            ],

            // --- DİNAMİK KEŞİF SORULARI ---
            if (discoveryState.isLoading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 32),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (showDiscoveryForm) ...[
              if (kDebugMode) _buildDebugBanner(discoveryState),
              Builder(
                builder: (context) {
                  final currentStep = discoveryState
                      .form!
                      .steps[discoveryState.currentStepIndex];
                  if (currentStep.questions.isEmpty) {
                    return Text(
                      "Bu adımda soru bulunmuyor.",
                      style: TextStyle(color: text),
                    );
                  }

                  final safeIndex = _currentQuestionIndex.clamp(
                    0,
                    currentStep.questions.length - 1,
                  );
                  final question = currentStep.questions[safeIndex];
                  final options = ServiceTypeFallbacks.resolveOptions(
                    widget.serviceName,
                    question.options,
                  );

                  _logJobCreateUi(
                    currentStep: discoveryState.currentStepIndex,
                    optionCount: options.length,
                  );

                  if (options.isEmpty) {
                    return Text(
                      'Bu kategori için hizmet seçenekleri yüklenemedi.',
                      style: TextStyle(color: text, fontSize: 15),
                    );
                  }

                  return Padding(
                    padding: EdgeInsets.only(bottom: 24.h),
                    child: DynamicQuestionWidget(
                      question: question,
                      categoryName: widget.serviceName,
                      currentValue: discoveryState.answers[question.id],
                      onAnswerChanged: (val) {
                        discoveryNotifier.setAnswer(question.id, val);
                        setState(() {
                          _selectedServiceType = _resolveSelectedServiceType(
                            options,
                            val,
                          );
                        });
                      },
                    ),
                  );
                },
              ),
            ] else if (_isDiscoveryEnabled && discoveryState.form == null) ...[
              Text(
                'Bu kategori için hizmet seçenekleri yüklenemedi.',
                style: TextStyle(color: text, fontSize: 15),
              ),
            ],
            // 3. Zamanlama Seçimi
            // Sadece keşif kapalıysa VEYA keşif açık ve son adımdaysak göster
            if (!_isDiscoveryEnabled ||
                (showDiscoveryForm &&
                    discoveryState.currentStepIndex ==
                        discoveryState.form!.steps.length - 1 &&
                    discoveryState
                            .form!
                            .steps[discoveryState.currentStepIndex]
                            .questions[_currentQuestionIndex]
                            .type ==
                        QuestionType.photo)) ...[
              Text("Ne Zaman?", style: _headerStyle(text)),
              SizedBox(height: 16.h),
              Container(
                padding: EdgeInsets.all(4.w),
                decoration: BoxDecoration(
                  color: surface,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  children: AppConstants.dateOptions.map((option) => 
                    _buildDateOption(option, primary, text)
                  ).toList(),
                ),
              ),
              SizedBox(height: 32.h),
            ],



            // --- ESKİ STATİK ALANLAR (Sadece Keşif Modülü Yoksa Göster) ---
            if (!_isDiscoveryEnabled) ...[
              // 4. Malzeme Durumu, Açıklama, Fotoğraf...
              // (Kod tekrarını önlemek için burayı sade bıraktım, normal akışta discovery yoksa burası doludur)
              // Hızlı çözüm: Eski kod bloklarını buraya taşıyorum (copy-paste mantığıyla) ama 'discovery varsa gizle' mantığıyla
              // 4. Malzeme Durumu (Switch)
              Container(
                padding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                decoration: BoxDecoration(
                  color: surface,
                  border: Border.all(
                    color: AppTheme.secondaryGrey.withOpacity(0.35),
                  ),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: EdgeInsets.all(8.w),
                          decoration: BoxDecoration(
                            color: AppTheme.accentMustard.withOpacity(0.12),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.inventory_2_outlined,
                            color: AppTheme.accentMustard,
                            size: 20,
                          ),
                        ),
                        SizedBox(width: 12.w),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Malzeme Gerekli mi?",
                              style: TextStyle(
                                fontWeight: FontWeight.bold,
                                color: text,
                              ),
                            ),
                            Text(
                              "Malzemeyi usta getirsin",
                              style: TextStyle(color: softText, fontSize: 12),
                            ),
                          ],
                        ),
                      ],
                    ),
                    Switch.adaptive(
                      value: _materialIncluded,
                      activeColor: primary,
                      onChanged: (value) =>
                          setState(() => _materialIncluded = value),
                    ),
                  ],
                ),
              ),

              SizedBox(height: 32.h),

              // 5. Açıklama Alanı
              Text("Ek Açıklama", style: _headerStyle(text)),
              SizedBox(height: 16.h),
              TextField(
                maxLines: 4,
                decoration: InputDecoration(
                  hintText:
                      "Sorunu kısaca anlat (Örn: Musluk damlatıyor, contası değişmeli...)",
                  hintStyle: TextStyle(color: softText, fontSize: 14),
                  filled: true,
                  fillColor: surface,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                    borderSide: BorderSide.none,
                  ),
                ),
              ),

              SizedBox(height: 16.h),

              // 6. Fotoğraf Yükleme Butonu
              InkWell(
                onTap: () {
                  debugPrint("Kamera açılıyor...");
                },
                borderRadius: BorderRadius.circular(16),
                child: Container(
                  width: double.infinity,
                  padding: EdgeInsets.symmetric(vertical: 20),
                  decoration: BoxDecoration(
                    border: Border.all(
                      color: AppTheme.secondaryGrey.withOpacity(0.25),
                    ),
                    borderRadius: BorderRadius.circular(16),
                    color: surface,
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withOpacity(0.12),
                        blurRadius: 10,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.camera_alt_outlined,
                        color: AppTheme.accentMustard,
                        size: 32,
                      ),
                      SizedBox(height: 8.h),
                      Text(
                        "+ Fotoğraf / Video Ekle",
                        style: TextStyle(
                          color: text,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],

          ],
        ),
      ),

      // --- ALT BUTON (DEVAM ET) ---
      bottomNavigationBar: CustomerFlowBottomBar(
        backgroundColor: surface,
        child: showDiscoveryForm
            ? CustomerFlowNavButtons(
                primaryColor: primary,
                textColor: text,
                nextEnabled: _canProceedCurrentQuestion(discoveryState),
                onBack: () {
                  _goToPreviousQuestionOrStep(
                    discoveryState,
                    discoveryNotifier,
                  );
                },
                onNext: () {
                  if (!_canProceedCurrentQuestion(discoveryState)) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Hizmet türü seçmeden devam edemezsin.'),
                      ),
                    );
                    return;
                  }
                  _goToNextQuestionOrStep(
                    discoveryState,
                    discoveryNotifier,
                  );
                },
              )
            : SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () {
                    if (_isDiscoveryEnabled) {
                      if (discoveryNotifier.canProceed) {
                        final formattedDesc =
                            discoveryState.form?.generateReadableDescription(
                              discoveryState.answers,
                            ) ??
                            "Hizmet talebi";

                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (context) => OfferScreen(
                              serviceName: widget.serviceName,
                              discoveryAnswers: discoveryState.answers,
                              selectedDate: _selectedDate,
                              formattedDescription: formattedDesc,
                            ),
                          ),
                        );
                      } else {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text("Lütfen gerekli alanları doldurun."),
                          ),
                        );
                      }
                    } else {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => OfferScreen(
                            serviceName: widget.serviceName,
                            selectedDate: _selectedDate,
                          ),
                        ),
                      );
                    }
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primary,
                    foregroundColor: AppTheme.backgroundOlive,
                    padding: EdgeInsets.symmetric(
                      vertical: CustomerFlowLayout.buttonVerticalPadding(context),
                    ),
                    minimumSize: const Size(double.infinity, 44),
                    shape: RoundedRectangleBorder(
                      borderRadius: CustomerFlowLayout.buttonRadius(context),
                    ),
                    elevation: 0,
                  ),
                  child: Text(
                    _isDiscoveryEnabled
                        ? (discoveryState.currentStepIndex >=
                                  (discoveryState.form?.steps.length ?? 0) - 1
                              ? "Tamamla"
                              : "Devam Et")
                        : "Devam Et",
                    style: TextStyle(
                      fontSize: CustomerFlowLayout.buttonFontSize(context),
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
      ),
    );
  }

  // --- YARDIMCI METOTLAR ---

  void _logJobCreateUi({required int currentStep, required int optionCount}) {
    if (!kDebugMode) return;
    debugPrint(
      '[JobCreateUI] currentStep=$currentStep '
      'selectedCategory=${widget.serviceName} '
      'optionCount=$optionCount '
      'selectedServiceType=$_selectedServiceType',
    );
  }

  Widget _buildDebugBanner(DiscoveryState discoveryState) {
    final currentStep = discoveryState.form!.steps[discoveryState.currentStepIndex];
    final question = currentStep.questions.isNotEmpty
        ? currentStep.questions[_currentQuestionIndex.clamp(
            0,
            currentStep.questions.length - 1,
          )]
        : null;
    final optionCount = ServiceTypeFallbacks.resolveOptions(
      widget.serviceName,
      question?.options,
    ).length;

    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        'DEBUG step=${discoveryState.currentStepIndex} '
        'category=${widget.serviceName} '
        'options=$optionCount '
        'selected=$_selectedServiceType',
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.55), fontSize: 11),
      ),
    );
  }

  String? _resolveSelectedServiceType(
    List<QuestionOption> options,
    dynamic value,
  ) {
    if (value == null) return null;
    if (value is List && value.isNotEmpty) {
      final match = options.firstWhere(
        (opt) => opt.id == value.first,
        orElse: () => QuestionOption(id: value.first.toString(), label: value.first.toString()),
      );
      return match.label;
    }
    final id = value.toString();
    final match = options.firstWhere(
      (opt) => opt.id == id,
      orElse: () => QuestionOption(id: id, label: id),
    );
    return match.label;
  }

  TextStyle _headerStyle(Color color) {
    return TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: color);
  }

  // Tarih Seçimi İçin Özel Widget
  Widget _buildDateOption(String text, Color pillColor, Color textColor) {
    final bool isSelected = _selectedDate == text;
    return Expanded(
      child: GestureDetector(
        onTap: () async {
          if (text == AppConstants.dateOptions.last) {
            final picked = await showDatePicker(
              context: context,
              initialDate:
                  _customSelectedDate ??
                  DateTime.now().add(const Duration(days: 1)),
              firstDate: DateTime.now(),
              lastDate: DateTime.now().add(const Duration(days: 365)),
              builder: (context, child) {
                return Theme(
                  data: Theme.of(context).copyWith(
                    colorScheme: ColorScheme.light(
                      primary: AppTheme.accentMustard,
                      onPrimary: Colors.black,
                      surface: AppTheme.surfaceOlive,
                      onSurface: AppTheme.textCream,
                    ),
                    dialogBackgroundColor: AppTheme.surfaceOlive,
                  ),
                  child: child ?? const SizedBox.shrink(),
                );
              },
            );
            if (picked != null) {
              setState(() {
                _customSelectedDate = picked;
                _selectedDate = picked.toIso8601String().split('T').first;
              });
            }
            return;
          }
          setState(() {
            _customSelectedDate = null;
            _selectedDate = text;
          });
        },
        child: Container(
          alignment: Alignment.center,
          padding: EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            color: isSelected
                ? pillColor.withOpacity(0.15)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            boxShadow: isSelected
                ? [
                    BoxShadow(
                      color: Colors.black.withOpacity(0.12),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
                    ),
                  ]
                : null,
          ),
          child: Text(
            (text == "Tarih Seç" && _customSelectedDate != null)
                ? "${_customSelectedDate!.day.toString().padLeft(2, '0')}.${_customSelectedDate!.month.toString().padLeft(2, '0')}.${_customSelectedDate!.year}"
                : text,
            style: TextStyle(
              fontWeight: FontWeight.w600,
              color: isSelected ? textColor : textColor.withOpacity(0.6),
            ),
          ),
        ),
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
    if (!question.isRequired) return true;

    final answer = state.answers[question.id];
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

    return answer != null && answer.toString().isNotEmpty;
  }

  void _goToPreviousQuestionOrStep(
    DiscoveryState state,
    DiscoveryNotifier notifier,
  ) {
    if (state.form == null) return;
    final currentStep = state.form!.steps[state.currentStepIndex];
    if (currentStep.questions.isNotEmpty && _currentQuestionIndex > 0) {
      setState(() {
        _currentQuestionIndex--;
      });
      return;
    }

    if (state.currentStepIndex > 0) {
      final currentStepIndex = state.currentStepIndex;
      notifier.previousStep();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        final newState = ref.read(discoveryProvider);
        if (newState.currentStepIndex == currentStepIndex) {
          Navigator.pop(context);
          return;
        }
        final prevStep = newState.form!.steps[newState.currentStepIndex];
        final lastQuestionIndex = (prevStep.questions.length - 1).clamp(
          0,
          prevStep.questions.length - 1,
        );
        setState(() {
          _lastStepIndex = newState.currentStepIndex;
          _currentQuestionIndex = lastQuestionIndex;
        });
      });
      return;
    }

    Navigator.pop(context);
  }

  void _goToNextQuestionOrStep(
    DiscoveryState state,
    DiscoveryNotifier notifier,
  ) {
    if (state.form == null) return;
    final currentStep = state.form!.steps[state.currentStepIndex];
    if (currentStep.questions.isNotEmpty &&
        _currentQuestionIndex < currentStep.questions.length - 1) {
      setState(() {
        _currentQuestionIndex++;
      });
      return;
    }

    final currentStepIndex = state.currentStepIndex;
    notifier.nextStep();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final newState = ref.read(discoveryProvider);
      if (newState.currentStepIndex == currentStepIndex) {
        final formattedDesc =
            newState.form?.generateReadableDescription(newState.answers) ??
            "Hizmet talebi";
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => OfferScreen(
              serviceName: widget.serviceName,
              discoveryAnswers: newState.answers,
              selectedDate: _selectedDate,
              formattedDescription: formattedDesc,
            ),
          ),
        );
        return;
      }

      setState(() {
        _lastStepIndex = newState.currentStepIndex;
        _currentQuestionIndex = 0;
      });
    });
  }
}
