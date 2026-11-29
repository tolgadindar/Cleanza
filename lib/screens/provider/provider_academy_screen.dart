import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/dashboard_access.dart';
import '../../core/errors/safe_user_error.dart';
import '../../services/academy_service.dart';
import '../../widgets/provider/provider_training_video_card.dart';

class ProviderAcademyScreen extends ConsumerStatefulWidget {
  const ProviderAcademyScreen({super.key});

  @override
  ConsumerState<ProviderAcademyScreen> createState() =>
      _ProviderAcademyScreenState();
}

class _ProviderAcademyScreenState extends ConsumerState<ProviderAcademyScreen> {
  final _service = AcademyService();
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _status;
  Map<String, dynamic>? _activeCourse;
  List<Map<String, dynamic>> _questions = const [];
  final Map<String, dynamic> _answers = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Aktif Süper Test koşusu varsa 'sandbox' + o testRunId. Yoksa, hesabın
  /// kendi sandbox işareti (isTestData + testRunId — TEST_ACTORS.md'deki
  /// düz sandbox hesapları için, Süper Test persona'sı çalıştırmıyor olsalar
  /// bile) kullanılır. İkisi de yoksa 'live'.
  /// AcademyService'in varsayılanı ('sandbox') gerçek usta hesaplarını da
  /// yanlışlıkla test verisi gibi işaretlerdi — bkz. görev #68. Ardından
  /// sadece activeSuperTestRunId'ye bakmak da TEST_ACTORS.md hesaplarını
  /// yanlışlıkla 'live' işaretledi (backend assertEnvironmentIsolation bu
  /// hesapların isTestData:true olduğunu görünce "Ortam eşleşmiyor" ile
  /// reddediyordu — canlı QA sırasında bulunan regresyon).
  ({String environment, String? testRunId}) get _envArgs {
    final profile = ref.read(providerDashboardAccessProvider).profile;
    final superTestRunId = (profile?.activeSuperTestRunId ?? '').trim();
    if (superTestRunId.isNotEmpty) {
      return (environment: 'sandbox', testRunId: superTestRunId);
    }
    if (profile?.isTestData == true) {
      final ownRunId = (profile?.testRunId ?? '').trim();
      return (
        environment: 'sandbox',
        testRunId: ownRunId.isEmpty ? null : ownRunId,
      );
    }
    return (environment: 'live', testRunId: null);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final env = _envArgs;
      final status = await _service.getProviderAcademyStatus(
        environment: env.environment,
        testRunId: env.testRunId,
      );
      setState(() {
        _status = status;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        );
        _loading = false;
      });
    }
  }

  List<Map<String, dynamic>> get _catalogCourses =>
      List<Map<String, dynamic>>.from(
        _status?['catalogCourses'] as List? ?? const [],
      );

  Map<String, dynamic> get _summary =>
      Map<String, dynamic>.from(_status?['summary'] as Map? ?? {});

  Future<void> _startCourse(Map<String, dynamic> course) async {
    final courseId = '${course['courseId']}';
    final status = '${course['status'] ?? 'not_started'}';
    final env = _envArgs;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (status == 'not_started') {
        await _service.enrollProviderInCourse({
          'courseId': courseId,
          'environment': env.environment,
          if (env.testRunId != null) 'testRunId': env.testRunId,
        });
      }
      final coursePayload = await _service.getAcademyCourse(
        courseId: courseId,
        environment: env.environment,
        testRunId: env.testRunId,
      );
      final assessment = Map<String, dynamic>.from(
        coursePayload['assessment'] as Map? ?? {},
      );
      setState(() {
        _activeCourse = Map<String, dynamic>.from(
          coursePayload['course'] as Map? ?? course,
        );
        _questions = List<Map<String, dynamic>>.from(
          assessment['questions'] as List? ?? const [],
        );
        _answers.clear();
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        );
        _loading = false;
      });
    }
  }

  Future<void> _submitAssessment() async {
    if (_activeCourse == null) return;
    setState(() => _loading = true);
    final answers = _questions.map((q) {
      final id = '${q['questionId']}';
      final type = '${q['type']}';
      if (type == 'multiple_choice') {
        return {'questionId': id, 'selectedIndex': _answers[id]};
      }
      return {'questionId': id, 'value': _answers[id] == true};
    }).toList();
    final env = _envArgs;
    try {
      final result = await _service.submitAcademyAssessment({
        'courseId': _activeCourse!['courseId'],
        'answers': answers,
        'environment': env.environment,
        if (env.testRunId != null) 'testRunId': env.testRunId,
      });
      setState(() {
        _loading = false;
        _activeCourse = null;
        _questions = const [];
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result['passed'] == true
                ? 'Sınav geçildi (${result['score']}%)'
                : 'Sınav başarısız (${result['score']}%)',
          ),
        ),
      );
      await _load();
    } on FirebaseFunctionsException catch (e) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            e.message?.trim().isNotEmpty == true
                ? e.message!
                : 'Sınav gönderilemedi. Lütfen tekrar deneyin.',
          ),
        ),
      );
    } catch (_) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Sınav gönderilemedi. Lütfen tekrar deneyin.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_error != null) return Scaffold(body: Center(child: Text(_error!)));
    if (_activeCourse != null) return _buildAssessment();

    final sections = Map<String, dynamic>.from(
      _status?['sections'] as Map? ?? {},
    );
    final required = List<Map<String, dynamic>>.from(
      sections['required'] as List? ?? _catalogCourses,
    );
    final inProgress = List<Map<String, dynamic>>.from(
      sections['inProgress'] as List? ?? const [],
    );
    final completed = List<Map<String, dynamic>>.from(
      sections['completed'] as List? ?? const [],
    );

    return DefaultTabController(
      length: 6,
      child: Scaffold(
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.provider,
          title: 'Cleanza Akademi',
          bottom: const TabBar(
            isScrollable: true,
            tabs: [
              Tab(text: 'Kılavuz'),
              Tab(text: 'Zorunlu Eğitimler'),
              Tab(text: 'Devam Edenler'),
              Tab(text: 'Tamamlananlar'),
              Tab(text: 'Sınavlar'),
              Tab(text: 'Sertifikalarım'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _guideList(),
            _mandatoryCatalogList(required),
            _courseList(inProgress, emptyLabel: 'Devam eden eğitim yok'),
            _courseList(completed, emptyLabel: 'Tamamlanan eğitim yok'),
            _examList(required),
            _certList(),
          ],
        ),
      ),
    );
  }

  /// Tüm eğitimlerin (zorunlu + opsiyonel) kılavuz içeriğini durumdan
  /// (tamamlandı/süresi geçti) bağımsız olarak her zaman gösterir.
  Widget _guideList() {
    final optional = List<Map<String, dynamic>>.from(
      _status?['optionalCourses'] as List? ?? const [],
    );
    final all = [..._catalogCourses, ...optional];
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: all.length + 1,
      itemBuilder: (context, index) {
        if (index == 0) {
          return const Padding(
            padding: EdgeInsets.only(bottom: 12),
            child: ProviderTrainingVideoCard(),
          );
        }
        final course = all[index - 1];
        final title = '${course['title'] ?? course['courseId']}';
        final description = '${course['description'] ?? ''}'.trim();
        final modules = List<Map<String, dynamic>>.from(
          course['modules'] as List? ?? const [],
        );
        final status = '${course['status'] ?? 'not_started'}';
        return Card(
          margin: const EdgeInsets.only(bottom: 8),
          child: ExpansionTile(
            title: Text(title),
            subtitle: description.isEmpty ? null : Text(description),
            trailing: status == 'completed'
                ? const Chip(label: Text('Tamamlandı'))
                : null,
            children: [
              if (modules.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('Bu eğitim için kılavuz içeriği eklenmemiş.'),
                )
              else
                ...modules.map(
                  (mod) => Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${mod['title'] ?? ''}',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 6),
                        Text('${mod['content'] ?? ''}'),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _mandatoryCatalogList(List<Map<String, dynamic>> items) {
    if (_summary['catalogConfigured'] != true) {
      return const Center(
        child: Text('Yapılandırılmış zorunlu eğitim bulunmuyor.'),
      );
    }
    if (_summary['allMandatoryCompleted'] == true) {
      return const Center(child: Text('Tüm zorunlu eğitimler tamamlandı.'));
    }
    if (items.isEmpty) {
      return const Center(
        child: Text('Zorunlu eğitimler hazır. Başlamak için bir kurs seçin.'),
      );
    }
    return _courseList(items, emptyLabel: 'Zorunlu eğitim bulunamadı');
  }

  static const Map<String, String> _statusLabelsTr = {
    'not_started': 'Başlanmadı',
    'enrolled': 'Kayıtlı',
    'in_progress': 'Devam ediyor',
    'completed': 'Tamamlandı',
    'failed': 'Başarısız',
    'expired': 'Süresi doldu',
  };

  static String _statusLabel(dynamic status) {
    final key = '${status ?? 'not_started'}';
    return _statusLabelsTr[key] ?? key;
  }

  Widget _courseList(
    List<Map<String, dynamic>> items, {
    String? emptyLabel,
    String? actionLabel,
  }) {
    if (items.isEmpty) {
      return Center(child: Text(emptyLabel ?? 'Kayıt yok'));
    }
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final item = items[index];
        final title = '${item['title'] ?? item['courseId']}';
        final description = '${item['description'] ?? ''}'.trim();
        final uiAction = actionLabel ?? '${item['uiAction'] ?? 'Başla'}';
        final completed = '${item['status']}' == 'completed';
        final statusLabel = _statusLabel(item['status']);
        return ListTile(
          title: Text(title),
          subtitle: description.isEmpty
              ? Text('Durum: $statusLabel')
              : Text('$description\nDurum: $statusLabel'),
          isThreeLine: description.isNotEmpty,
          trailing: completed
              ? const Chip(label: Text('Tamamlandı'))
              : FilledButton(
                  onPressed: () => _startCourse(item),
                  child: Text(uiAction),
                ),
        );
      },
    );
  }

  Widget _examList(List<Map<String, dynamic>> items) {
    final examReady = items
        .where(
          (c) =>
              '${c['status']}' == 'enrolled' ||
              '${c['status']}' == 'in_progress',
        )
        .toList();
    return _courseList(
      examReady,
      emptyLabel: 'Sınava girilecek eğitim yok',
      actionLabel: 'Sınava Gir',
    );
  }

  Widget _certList() {
    final certs = List<Map<String, dynamic>>.from(
      _status?['certifications'] as List? ?? const [],
    );
    if (certs.isEmpty) return const Center(child: Text('Sertifika yok'));
    final titleByCourse = {
      for (final c in _catalogCourses) '${c['courseId']}': '${c['title']}',
    };
    return ListView.builder(
      itemCount: certs.length,
      itemBuilder: (_, i) {
        final c = certs[i];
        final courseId = '${c['courseId']}';
        final title = titleByCourse[courseId] ?? courseId;
        return ListTile(
          title: Text(title),
          subtitle: Text(
            'Durum: ${_statusLabel(c['status'])} • Puan: ${c['score'] ?? '-'}',
          ),
        );
      },
    );
  }

  Widget _buildAssessment() {
    return Scaffold(
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: '${_activeCourse?['title'] ?? 'Sınav'}',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ..._questions.map((q) {
            final id = '${q['questionId']}';
            final type = '${q['type']}';
            return Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${q['prompt']}',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 8),
                    if (type == 'multiple_choice')
                      ...List<String>.from(
                        q['options'] as List? ?? const [],
                      ).asMap().entries.map(
                        (entry) => RadioListTile<int>(
                          value: entry.key,
                          groupValue: _answers[id] as int?,
                          onChanged: (v) => setState(() => _answers[id] = v),
                          title: Text(entry.value),
                        ),
                      )
                    else
                      Row(
                        children: [
                          ChoiceChip(
                            label: const Text('Doğru'),
                            selected: _answers[id] == true,
                            onSelected: (_) =>
                                setState(() => _answers[id] = true),
                          ),
                          const SizedBox(width: 8),
                          ChoiceChip(
                            label: const Text('Yanlış'),
                            selected: _answers[id] == false,
                            onSelected: (_) =>
                                setState(() => _answers[id] = false),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _submitAssessment,
            child: const Text('Sınavı Gönder'),
          ),
        ],
      ),
    );
  }
}
