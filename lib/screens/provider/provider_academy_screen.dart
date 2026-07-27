import 'package:flutter/material.dart';

import '../../services/academy_service.dart';

class ProviderAcademyScreen extends StatefulWidget {
  const ProviderAcademyScreen({super.key});

  @override
  State<ProviderAcademyScreen> createState() => _ProviderAcademyScreenState();
}

class _ProviderAcademyScreenState extends State<ProviderAcademyScreen> {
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

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final status = await _service.getProviderAcademyStatus();
      setState(() {
        _status = status;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Akademi durumu yüklenemedi.';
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
    setState(() => _loading = true);
    if (status == 'not_started') {
      await _service.enrollProviderInCourse({'courseId': courseId});
    }
    final coursePayload = await _service.getAcademyCourse(courseId: courseId);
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
    final result = await _service.submitAcademyAssessment({
      'courseId': _activeCourse!['courseId'],
      'answers': answers,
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
      length: 5,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Cleanza Akademi'),
          bottom: const TabBar(
            isScrollable: true,
            tabs: [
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
        return ListTile(
          title: Text(title),
          subtitle: description.isEmpty
              ? Text('Durum: ${item['status'] ?? 'not_started'}')
              : Text('$description\nDurum: ${item['status'] ?? 'not_started'}'),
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
          subtitle: Text('Durum: ${c['status']} • Puan: ${c['score'] ?? '-'}'),
        );
      },
    );
  }

  Widget _buildAssessment() {
    return Scaffold(
      appBar: AppBar(title: Text('${_activeCourse?['title'] ?? 'Sınav'}')),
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
