import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../utils/feedback_utils.dart';
import '../models/user_model.dart';
import '../features/auth/controller/firestore_provider.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'provider_home_screen.dart';

class ProviderInterviewScreen extends ConsumerStatefulWidget {
  final UserModel user;
  const ProviderInterviewScreen({super.key, required this.user});

  @override
  ConsumerState<ProviderInterviewScreen> createState() => _ProviderInterviewScreenState();
}

class _ProviderInterviewScreenState extends ConsumerState<ProviderInterviewScreen> {
  final List<Map<String, String>> _questions = []; // [{id, question}]
  final Set<String> _answeredIds = {};

  final List<String> _categories = const [
    "Temizlik",
    "Su Tesisatı",
    "Elektrik",
    "Boya/Badana",
    "Montaj",
    "Tadilat",
    "Beyaz Eşya",
    "Kombi ve Klima",
    "Peyzaj",
    "Kapı / Pencere",
  ];

  final Map<String, List<String>> _subSkillsByCategory = const {
    "Temizlik": ["Ev temizliği", "Ofis temizliği", "İnşaat sonrası", "Halı/Koltuk yıkama"],
    "Su Tesisatı": ["Su kaçağı", "Tıkanıklık", "Kombi/Petek", "Doğalgaz tesisat"],
    "Elektrik": ["Kısa devre", "Sigorta/kaçak", "Aydınlatma", "Topraklama"],
    "Boya/Badana": ["Düz boya", "Alçı/Sıva", "Duvar kağıdı", "Saten"],
    "Montaj": ["Dolap/Kapı", "TV ünitesi", "Avize/Lamba", "Beyaz eşya"],
    "Tadilat": ["Banyo/WC", "Mutfak", "Zemin/Döşeme", "Çatı"],
    "Beyaz Eşya": ["Çamaşır", "Bulaşık", "Buzdolabı", "Fırın/Setüstü"],
    "Kombi ve Klima": ["Montaj", "Sökme/Takma", "Gaz dolumu", "Bakım/Temizlik"],
    "Peyzaj": ["Çim biçme", "Budama", "Sulama sistemi", "Bahçe düzenleme"],
    "Kapı / Pencere": ["Onarım", "Değişim", "Montaj", "Aksesuar"],
  };

  final List<String> _selected = [];
  String? _primaryCategory;
  final List<String> _selectedSubSkills = [];
  final TextEditingController _bioController = TextEditingController();
  final TextEditingController _experienceController = TextEditingController();
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    final existingCategories = widget.user.serviceCategories;
    if (existingCategories != null && existingCategories.isNotEmpty) {
      _selected.addAll(existingCategories);
    }
    _primaryCategory = widget.user.profession;
    final existingSubSkills = widget.user.subSkills;
    if (existingSubSkills != null && existingSubSkills.isNotEmpty) {
      _selectedSubSkills.addAll(existingSubSkills);
    }
    final existingBio = widget.user.bio;
    if (existingBio != null && existingBio.trim().isNotEmpty) {
      _bioController.text = existingBio.trim();
    }
    _loadQuestions();
  }

  @override
  void dispose() {
    _bioController.dispose();
    _experienceController.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> _effectiveServiceTypes(
    List<Map<String, dynamic>> serviceTypes,
  ) {
    if (serviceTypes.isNotEmpty) return serviceTypes;
    return _categories
        .map(
          (name) => {
            'name': name,
            'layers': [
              {'details': _subSkillsByCategory[name] ?? <String>[]},
            ],
          },
        )
        .toList();
  }

  List<String> _categoryNames(List<Map<String, dynamic>> serviceTypes) {
    if (serviceTypes.isEmpty) return List<String>.from(_categories);
    return serviceTypes
        .map((e) => e['name'] as String? ?? '')
        .where((name) => name.isNotEmpty)
        .toList();
  }

  Future<void> _loadQuestions() async {
    try {
      final snapshot = await FirebaseFirestore.instance
          .collection('provider_questions')
          .where('active', isEqualTo: true)
          .orderBy('order', descending: false)
          .get();
      final fetched = snapshot.docs
          .map((d) => {
                'id': d.id,
                'question': (d.data()['question'] as String?)?.trim() ?? '',
              })
          .where((m) => m['question']!.isNotEmpty)
          .toList();
      if (mounted) {
        setState(() {
          _questions
            ..clear()
            ..addAll(fetched);
        });
      }
    } catch (_) {
      // Sessiz geç: Koleksiyon yoksa default statik akış devam eder
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final serviceTypesAsync = ref.watch(serviceTypesProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: const Text("Kısa Mülakat"),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
      ),
      body: serviceTypesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, stack) {
          final effectiveServiceTypes = _effectiveServiceTypes(const []);
          final categories = _categoryNames(effectiveServiceTypes);
          return _buildInterviewForm(
            colorScheme: colorScheme,
            categories: categories,
            effectiveServiceTypes: effectiveServiceTypes,
            loadError: err.toString(),
          );
        },
        data: (serviceTypes) {
          final effectiveServiceTypes = _effectiveServiceTypes(serviceTypes);
          final categories = _categoryNames(effectiveServiceTypes);

          return _buildInterviewForm(
            colorScheme: colorScheme,
            categories: categories,
            effectiveServiceTypes: effectiveServiceTypes,
          );
        },
      ),
    );
  }

  Widget _buildInterviewForm({
    required ColorScheme colorScheme,
    required List<String> categories,
    required List<Map<String, dynamic>> effectiveServiceTypes,
    String? loadError,
  }) {
    return Padding(
      padding: EdgeInsets.all(20.w),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (loadError != null)
              Padding(
                padding: EdgeInsets.only(bottom: 12.h),
                child: Text(
                  'Kategoriler yüklenemedi, varsayılan liste kullanılıyor.',
                  style: TextStyle(color: colorScheme.error, fontSize: 13),
                ),
              ),
            if ((widget.user.displayName ?? '').trim().isNotEmpty)
              Padding(
                padding: EdgeInsets.only(bottom: 12.h),
                child: Text(
                  'Merhaba ${widget.user.displayName!.trim()}, usta profilinizi tamamlayın.',
                  style: TextStyle(
                    color: colorScheme.onBackground.withOpacity(0.85),
                    fontSize: 14,
                  ),
                ),
              ),
            if (_questions.isNotEmpty) ...[
                    Text(
                      "Kısa sorular",
                      style: TextStyle(
                        color: colorScheme.onBackground,
                        fontWeight: FontWeight.bold,
                        fontSize: 18,
                      ),
                    ),
                    SizedBox(height: 12.h),
                    ..._questions.map(
                      (q) => CheckboxListTile(
                        value: _answeredIds.contains(q['id']),
                        onChanged: (val) {
                          setState(() {
                            if (val == true) {
                              _answeredIds.add(q['id']!);
                            } else {
                              _answeredIds.remove(q['id']);
                            }
                          });
                        },
                        title: Text(q['question']!, style: TextStyle(color: colorScheme.onSurface)),
                        controlAffinity: ListTileControlAffinity.leading,
                        activeColor: AppTheme.accentMustard,
                        checkColor: AppTheme.backgroundOlive,
                        contentPadding: EdgeInsets.zero,
                      ),
                    ),
                    SizedBox(height: 16.h),
                  ],
                  Text(
                    "Hangi işlerden anlıyorsunuz?",
                    style: TextStyle(
                      color: colorScheme.onBackground,
                      fontWeight: FontWeight.bold,
                      fontSize: 18,
                    ),
                  ),
                  SizedBox(height: 12.h),
                  DropdownButtonFormField<String>(
                    value: categories.contains(_primaryCategory) ? _primaryCategory : null,
                    decoration: InputDecoration(
                      labelText: "Ana kategori (zorunlu)",
                      labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.8)),
                      filled: true,
                      fillColor: colorScheme.surface,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: BorderSide(color: colorScheme.onSurface.withOpacity(0.25)),
                      ),
                    ),
                    items: categories
                        .map((c) => DropdownMenuItem<String>(
                              value: c,
                              child: Text(c),
                            ))
                        .toList(),
                    onChanged: (val) {
                      setState(() {
                        _primaryCategory = val;
                        _selectedSubSkills.clear();
                        if (val != null && !_selected.contains(val)) {
                          _selected.add(val);
                        }
                      });
                    },
                  ),
                  SizedBox(height: 12.h),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: categories.map((cat) {
                      final selected = _selected.contains(cat);
                      return ChoiceChip(
                        label: Text(cat),
                        selected: selected,
                        onSelected: (val) {
                          setState(() {
                            if (val) {
                              _selected.add(cat);
                            } else {
                              _selected.remove(cat);
                              if (_primaryCategory == cat) _primaryCategory = null;
                              
                              // Bu kategoriye ait subskill'leri temizle
                              final type = effectiveServiceTypes.firstWhere(
                                (e) => e['name'] == cat,
                                orElse: () => {},
                              );
                              if (type.isNotEmpty) {
                                final layers = type['layers'] as List<dynamic>? ?? [];
                                final skills = layers.expand((l) => (l['details'] as List? ?? []).map((x)=>x.toString())).toList();
                                _selectedSubSkills.removeWhere((s) => skills.contains(s));
                              }
                            }
                          });
                        },
                        selectedColor: AppTheme.accentMustard,
                        labelStyle: TextStyle(
                          color: selected ? AppTheme.backgroundOlive : AppTheme.textCream,
                          fontWeight: FontWeight.w600,
                        ),
                        backgroundColor: AppTheme.surfaceOlive,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                          side: BorderSide(
                            color: selected ? AppTheme.accentMustard : AppTheme.secondaryGrey.withOpacity(0.4),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  SizedBox(height: 12.h),
                  if (_primaryCategory != null)
                    Builder(
                      builder: (context) {
                         final type = effectiveServiceTypes.firstWhere(
                           (e) => e['name'] == _primaryCategory,
                           orElse: () => {},
                         );
                         List<String> currentSkills = [];
                         if (type.isNotEmpty) {
                             final layers = type['layers'] as List<dynamic>? ?? [];
                             currentSkills = layers.expand((l) => (l['details'] as List? ?? []).map((x)=>x.toString())).toList().cast<String>();
                         }

                         return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              "Bu kategorideki uzmanlıklar",
                              style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.w600),
                            ),
                            SizedBox(height: 8.h),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: currentSkills
                                  .map((s) => FilterChip(
                                        label: Text(s),
                                        selected: _selectedSubSkills.contains(s),
                                        onSelected: (val) {
                                          setState(() {
                                            if (val) {
                                              _selectedSubSkills.add(s);
                                            } else {
                                              _selectedSubSkills.remove(s);
                                            }
                                          });
                                        },
                                        selectedColor: AppTheme.accentMustard,
                                        labelStyle: TextStyle(
                                          color: _selectedSubSkills.contains(s) ? AppTheme.backgroundOlive : AppTheme.textCream,
                                          fontWeight: FontWeight.w600,
                                        ),
                                        backgroundColor: AppTheme.surfaceOlive,
                                        side: BorderSide(
                                          color: _selectedSubSkills.contains(s)
                                              ? AppTheme.accentMustard
                                              : AppTheme.secondaryGrey.withOpacity(0.4),
                                        ),
                                      ))
                                  .toList(),
                            ),
                          ],
                        );
                      }
                    ),
                  SizedBox(height: 16.h),
                  TextField(
                    controller: _experienceController,
                    keyboardType: TextInputType.number,
                    style: TextStyle(color: colorScheme.onSurface),
                    decoration: InputDecoration(
                      labelText: "Deneyim yılı (isteğe bağlı)",
                      labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                      filled: true,
                      fillColor: colorScheme.surface,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                  SizedBox(height: 12.h),
                  TextField(
                    controller: _bioController,
                    maxLines: 3,
                    style: TextStyle(color: colorScheme.onSurface),
                    decoration: InputDecoration(
                      labelText: "Kısa tanım (isteğe bağlı)",
                      hintText: "Örn: 8 yıllık tesisat ustasıyım, acil işler önceliğim.",
                      labelStyle: TextStyle(color: colorScheme.onSurface.withOpacity(0.7)),
                      filled: true,
                      fillColor: colorScheme.surface,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                  SizedBox(height: 24.h),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _isSaving ? null : _saveSurvey,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: AppTheme.backgroundOlive,
                        padding: EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      child: _isSaving
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                valueColor: AlwaysStoppedAnimation<Color>(AppTheme.textCream),
                              ),
                            )
                          : const Text("Kaydet ve Devam Et", style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            ),
          );
  }

  Future<void> _saveSurvey() async {
    if (_primaryCategory == null) {
      showThemedSnackBar(context, "Lütfen ana kategori seçin.", type: FeedbackType.error);
      return;
    }
    if (_selected.isEmpty) {
      showThemedSnackBar(context, "En az bir kategori seçin.", type: FeedbackType.error);
      return;
    }
    setState(() => _isSaving = true);
    try {
      final firestore = ref.read(firestoreServiceProvider);
      final updated = widget.user.copyWith(
        serviceCategories: _selected,
        subSkills: _selectedSubSkills.isNotEmpty ? _selectedSubSkills : widget.user.subSkills,
        profession: _primaryCategory ?? widget.user.profession,
        bio: _bioController.text.trim().isNotEmpty ? _bioController.text.trim() : widget.user.bio,
        updatedAt: DateTime.now(),
      );
      await firestore.updateUser(updated);
      // Usta sorusu yanıtlarını sakla
      if (_answeredIds.isNotEmpty) {
        await FirebaseFirestore.instance.collection('users').doc(widget.user.uid).set(
          {
            'providerQuestionAnswers': _answeredIds.toList(),
          },
          SetOptions(merge: true),
        );
      }
      if (mounted) {
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => const ProviderHomeScreen()),
          (route) => false,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, "Kaydedilemedi: $e", type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }
}
