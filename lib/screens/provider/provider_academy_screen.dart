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

  Future<void> _startCourse(String courseId) async {
    setState(() => _loading = true);
    await _service.enrollProviderInCourse({'courseId': courseId});
    final course = await _service.getAcademyCourse(courseId: courseId);
    final assessment = Map<String, dynamic>.from(
      course['assessment'] as Map? ?? {},
    );
    setState(() {
      _activeCourse = Map<String, dynamic>.from(course['course'] as Map? ?? {});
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
    if (_loading)
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (_error != null) return Scaffold(body: Center(child: Text(_error!)));
    if (_activeCourse != null) return _buildAssessment();
    final sections = Map<String, dynamic>.from(
      _status?['sections'] as Map? ?? {},
    );
    final required = List<Map<String, dynamic>>.from(
      sections['required'] as List? ?? const [],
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
            _courseList(required, emptyLabel: 'Tüm zorunlu eğitimler tamam'),
            _courseList(inProgress, emptyLabel: 'Devam eden eğitim yok'),
            _courseList(completed, emptyLabel: 'Tamamlanan eğitim yok'),
            _courseList(required, actionLabel: 'Sınava gir'),
            _certList(),
          ],
        ),
      ),
    );
  }

  Widget _courseList(
    List<Map<String, dynamic>> items, {
    String? emptyLabel,
    String actionLabel = 'Başla',
  }) {
    if (items.isEmpty) return Center(child: Text(emptyLabel ?? 'Kayıt yok'));
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) {
        final item = items[index];
        final courseId = '${item['courseId']}';
        return ListTile(
          title: Text(courseId),
          subtitle: Text('Durum: ${item['status'] ?? 'enrolled'}'),
          trailing: FilledButton(
            onPressed: () => _startCourse(courseId),
            child: Text(actionLabel),
          ),
        );
      },
    );
  }

  Widget _certList() {
    final certs = List<Map<String, dynamic>>.from(
      _status?['certifications'] as List? ?? const [],
    );
    if (certs.isEmpty) return const Center(child: Text('Sertifika yok'));
    return ListView.builder(
      itemCount: certs.length,
      itemBuilder: (_, i) {
        final c = certs[i];
        return ListTile(
          title: Text('${c['courseId']}'),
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
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    if (type == 'multiple_choice')
                      ...List<String>.from(
                        q['options'] as List? ?? const [],
                      ).asMap().entries.map(
                        (e) => RadioListTile<int>(
                          value: e.key,
                          groupValue: _answers[id] as int?,
                          onChanged: (v) => setState(() => _answers[id] = v),
                          title: Text(e.value),
                        ),
                      )
                    else
                      Row(
                        children: [
                          TextButton(
                            onPressed: () =>
                                setState(() => _answers[id] = true),
                            child: const Text('Doğru'),
                          ),
                          TextButton(
                            onPressed: () =>
                                setState(() => _answers[id] = false),
                            child: const Text('Yanlış'),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
            );
          }),
          FilledButton(
            onPressed: _submitAssessment,
            child: const Text('Gönder'),
          ),
        ],
      ),
    );
  }
}
