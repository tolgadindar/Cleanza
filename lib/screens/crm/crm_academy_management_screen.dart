import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/academy_service.dart';

/// CRM: Akademi eğitimlerini listeler, yeni eğitim ekler, mevcut eğitimi
/// düzenler veya arşivler. Yetki: academy.content.manage (bkz.
/// CrmPermissionGuard.canAcademyContentManage) — daha önce tanımlı ama hiç
/// kullanılmayan bir yetki anahtarını gerçek bir ekrana bağlar.
class CrmAcademyManagementScreen extends StatefulWidget {
  const CrmAcademyManagementScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmAcademyManagementScreen> createState() =>
      _CrmAcademyManagementScreenState();
}

class _CrmAcademyManagementScreenState
    extends State<CrmAcademyManagementScreen> {
  final _service = AcademyService();
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _courses = const [];

  bool get _authorized =>
      CrmPermissionGuard.canAcademyContentManage(widget.staff);

  @override
  void initState() {
    super.initState();
    if (_authorized) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final courses = await _service.listCoursesForAdmin();
      courses.sort((a, b) => '${a['title']}'.compareTo('${b['title']}'));
      setState(() {
        _courses = courses;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Eğitimler yüklenemedi: $e';
        _loading = false;
      });
    }
  }

  Future<void> _openForm({Map<String, dynamic>? course}) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => _CourseFormScreen(service: _service, course: course),
      ),
    );
    if (saved == true) _load();
  }

  Future<void> _archive(Map<String, dynamic> course) async {
    final courseId = '${course['courseId']}';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Eğitimi Arşivle'),
        content: Text(
          '"${course['title']}" eğitimi arşivlenecek ve ustalara artık gösterilmeyecek. Onaylıyor musunuz?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Arşivle'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await _service.updateCourse({'courseId': courseId, 'isActive': false});
      if (mounted) _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Arşivleme başarısız: $e')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text(
            'Bu alan yalnızca akademi içerik yetkisine sahip personel içindir.',
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Akademi Yönetimi',
        actions: [
          IconButton(
            tooltip: 'Yenile',
            onPressed: _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openForm(),
        icon: const Icon(Icons.add),
        label: const Text('Yeni Eğitim Ekle'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : RefreshIndicator(
              onRefresh: _load,
              child: _courses.isEmpty
                  ? ListView(
                      children: const [
                        Padding(
                          padding: EdgeInsets.all(32),
                          child: Center(child: Text('Henüz eğitim yok.')),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _courses.length,
                      separatorBuilder: (_, __) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        final course = _courses[index];
                        final isActive = course['isActive'] != false;
                        final mandatory = course['mandatory'] == true;
                        final moduleCount =
                            (course['modules'] as List? ?? const []).length;
                        final questionCount = _toInt(course['questionCount']);
                        return ListTile(
                          title: Text('${course['title']}'),
                          subtitle: Text(
                            '${mandatory ? 'Zorunlu' : 'Opsiyonel'} · $moduleCount modül · $questionCount soru'
                            '${isActive ? '' : ' · Arşivlenmiş'}',
                          ),
                          trailing: PopupMenuButton<String>(
                            onSelected: (value) {
                              if (value == 'edit') _openForm(course: course);
                              if (value == 'archive') _archive(course);
                            },
                            itemBuilder: (_) => [
                              const PopupMenuItem(
                                value: 'edit',
                                child: Text('Düzenle'),
                              ),
                              if (isActive)
                                const PopupMenuItem(
                                  value: 'archive',
                                  child: Text('Arşivle'),
                                ),
                            ],
                          ),
                          onTap: () => _openForm(course: course),
                        );
                      },
                    ),
            ),
    );
  }
}

int _toInt(dynamic v) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  return 0;
}

class _ModuleDraft {
  _ModuleDraft({String? title, String? content})
    : titleController = TextEditingController(text: title ?? ''),
      contentController = TextEditingController(text: content ?? '');

  final TextEditingController titleController;
  final TextEditingController contentController;
}

class _QuestionDraft {
  _QuestionDraft({
    String? prompt,
    this.type = 'true_false',
    List<String>? options,
    this.correctIndex = 0,
    this.correctBool = true,
  }) : promptController = TextEditingController(text: prompt ?? ''),
       optionControllers = (options ?? const ['', ''])
           .map((o) => TextEditingController(text: o))
           .toList();

  final TextEditingController promptController;
  String type;
  final List<TextEditingController> optionControllers;
  int correctIndex;
  bool correctBool;
}

class _CourseFormScreen extends StatefulWidget {
  const _CourseFormScreen({required this.service, this.course});

  final AcademyService service;
  final Map<String, dynamic>? course;

  @override
  State<_CourseFormScreen> createState() => _CourseFormScreenState();
}

class _CourseFormScreenState extends State<_CourseFormScreen> {
  late final TextEditingController _title;
  late final TextEditingController _description;
  late final TextEditingController _passingScore;
  late final TextEditingController _attemptLimit;
  late final TextEditingController _validityDays;
  bool _mandatory = true;
  final List<_ModuleDraft> _modules = [];
  final List<_QuestionDraft> _questions = [];
  bool _saving = false;

  bool get _isEdit => widget.course != null;

  @override
  void initState() {
    super.initState();
    final c = widget.course;
    _title = TextEditingController(text: '${c?['title'] ?? ''}');
    _description = TextEditingController(text: '${c?['description'] ?? ''}');
    _passingScore = TextEditingController(text: '${c?['passingScore'] ?? 70}');
    _attemptLimit = TextEditingController(text: '${c?['attemptLimit'] ?? 3}');
    _validityDays = TextEditingController(text: '${c?['validityDays'] ?? 365}');
    _mandatory = c?['mandatory'] == true || c == null;

    final modules = List<Map<String, dynamic>>.from(
      c?['modules'] as List? ?? const [],
    );
    if (modules.isEmpty) {
      _modules.add(_ModuleDraft());
    } else {
      for (final m in modules) {
        _modules.add(
          _ModuleDraft(
            title: '${m['title'] ?? ''}',
            content: '${m['content'] ?? ''}',
          ),
        );
      }
    }

    final questions = List<Map<String, dynamic>>.from(
      c?['questions'] as List? ?? const [],
    );
    if (questions.isEmpty) {
      _questions.add(_QuestionDraft());
    } else {
      for (final q in questions) {
        final type = '${q['type'] ?? 'true_false'}';
        _questions.add(
          _QuestionDraft(
            prompt: '${q['prompt'] ?? ''}',
            type: type,
            options: type == 'multiple_choice'
                ? List<String>.from(
                    (q['options'] as List? ?? const ['', '']).map((o) => '$o'),
                  )
                : null,
            correctIndex: (q['correctIndex'] as num?)?.toInt() ?? 0,
            correctBool: q['correctBool'] == true,
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    _passingScore.dispose();
    _attemptLimit.dispose();
    _validityDays.dispose();
    for (final m in _modules) {
      m.titleController.dispose();
      m.contentController.dispose();
    }
    for (final q in _questions) {
      q.promptController.dispose();
      for (final o in q.optionControllers) {
        o.dispose();
      }
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) {
      _showError('Eğitim başlığı zorunludur.');
      return;
    }
    if (_modules.any(
      (m) =>
          m.titleController.text.trim().isEmpty ||
          m.contentController.text.trim().isEmpty,
    )) {
      _showError('Her modülün başlığı ve içeriği dolu olmalı.');
      return;
    }
    if (_questions.any((q) => q.promptController.text.trim().isEmpty)) {
      _showError('Her sorunun metni dolu olmalı.');
      return;
    }

    final modulesPayload = _modules
        .asMap()
        .entries
        .map(
          (e) => {
            'moduleId': 'm${e.key + 1}',
            'title': e.value.titleController.text.trim(),
            'content': e.value.contentController.text.trim(),
            'lessonCount': 1,
          },
        )
        .toList();

    final questionsPayload = _questions.asMap().entries.map((e) {
      final q = e.value;
      final base = <String, dynamic>{
        'questionId': 'q${e.key + 1}',
        'prompt': q.promptController.text.trim(),
        'type': q.type,
        'topicGroup': 'genel',
      };
      if (q.type == 'multiple_choice') {
        base['options'] = q.optionControllers
            .map((o) => o.text.trim())
            .where((o) => o.isNotEmpty)
            .toList();
        base['correctIndex'] = q.correctIndex;
      } else {
        base['correctBool'] = q.correctBool;
      }
      return base;
    }).toList();

    final payload = <String, dynamic>{
      if (_isEdit) 'courseId': widget.course!['courseId'],
      'title': _title.text.trim(),
      'description': _description.text.trim(),
      'mandatory': _mandatory,
      'passingScore': int.tryParse(_passingScore.text.trim()) ?? 70,
      'attemptLimit': int.tryParse(_attemptLimit.text.trim()) ?? 3,
      'validityDays': int.tryParse(_validityDays.text.trim()) ?? 365,
      'modules': modulesPayload,
      'questions': questionsPayload,
    };

    setState(() => _saving = true);
    try {
      if (_isEdit) {
        await widget.service.updateCourse(payload);
      } else {
        await widget.service.createCourse(payload);
      }
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      setState(() => _saving = false);
      if (mounted) _showError('Kaydedilemedi: $e');
    }
  }

  void _showError(String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: _isEdit ? 'Eğitimi Düzenle' : 'Yeni Eğitim Ekle',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: _title,
            decoration: const InputDecoration(labelText: 'Başlık'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _description,
            decoration: const InputDecoration(labelText: 'Açıklama'),
            maxLines: 2,
          ),
          const SizedBox(height: 12),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Zorunlu eğitim'),
            value: _mandatory,
            onChanged: (v) => setState(() => _mandatory = v),
          ),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _passingScore,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Geçme notu (%)',
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TextField(
                  controller: _attemptLimit,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Deneme hakkı'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TextField(
                  controller: _validityDays,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Geçerlilik (gün)',
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          Row(
            children: [
              const Text(
                'Modüller (Kılavuz İçeriği)',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              const Spacer(),
              TextButton.icon(
                onPressed: () => setState(() => _modules.add(_ModuleDraft())),
                icon: const Icon(Icons.add),
                label: const Text('Modül Ekle'),
              ),
            ],
          ),
          ..._modules.asMap().entries.map(
            (e) => Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: e.value.titleController,
                            decoration: const InputDecoration(
                              labelText: 'Modül başlığı',
                            ),
                          ),
                        ),
                        if (_modules.length > 1)
                          IconButton(
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () =>
                                setState(() => _modules.removeAt(e.key)),
                          ),
                      ],
                    ),
                    TextField(
                      controller: e.value.contentController,
                      decoration: const InputDecoration(
                        labelText: 'Kılavuz metni',
                      ),
                      maxLines: 5,
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 24),
          Row(
            children: [
              const Text(
                'Sınav Soruları',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              const Spacer(),
              TextButton.icon(
                onPressed: () =>
                    setState(() => _questions.add(_QuestionDraft())),
                icon: const Icon(Icons.add),
                label: const Text('Soru Ekle'),
              ),
            ],
          ),
          ..._questions.asMap().entries.map(
            (e) => _buildQuestionCard(e.key, e.value),
          ),
          const SizedBox(height: 32),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Text(_isEdit ? 'Kaydet' : 'Eğitimi Oluştur'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuestionCard(int index, _QuestionDraft q) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: q.promptController,
                    decoration: const InputDecoration(labelText: 'Soru metni'),
                  ),
                ),
                if (_questions.length > 1)
                  IconButton(
                    icon: const Icon(Icons.delete_outline),
                    onPressed: () => setState(() => _questions.removeAt(index)),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            DropdownButton<String>(
              value: q.type,
              items: const [
                DropdownMenuItem(
                  value: 'true_false',
                  child: Text('Doğru / Yanlış'),
                ),
                DropdownMenuItem(
                  value: 'multiple_choice',
                  child: Text('Çoktan Seçmeli'),
                ),
              ],
              onChanged: (v) => setState(() => q.type = v ?? 'true_false'),
            ),
            if (q.type == 'true_false')
              Row(
                children: [
                  ChoiceChip(
                    label: const Text('Doğru'),
                    selected: q.correctBool,
                    onSelected: (_) => setState(() => q.correctBool = true),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('Yanlış'),
                    selected: !q.correctBool,
                    onSelected: (_) => setState(() => q.correctBool = false),
                  ),
                ],
              )
            else
              Column(
                children: [
                  ...q.optionControllers.asMap().entries.map(
                    (oe) => Row(
                      children: [
                        Radio<int>(
                          value: oe.key,
                          // ignore: deprecated_member_use
                          groupValue: q.correctIndex,
                          // ignore: deprecated_member_use
                          onChanged: (v) =>
                              setState(() => q.correctIndex = v ?? 0),
                        ),
                        Expanded(
                          child: TextField(
                            controller: oe.value,
                            decoration: InputDecoration(
                              labelText: 'Seçenek ${oe.key + 1}',
                            ),
                          ),
                        ),
                        if (q.optionControllers.length > 2)
                          IconButton(
                            icon: const Icon(Icons.close, size: 18),
                            onPressed: () => setState(() {
                              q.optionControllers.removeAt(oe.key);
                              if (q.correctIndex >=
                                  q.optionControllers.length) {
                                q.correctIndex = 0;
                              }
                            }),
                          ),
                      ],
                    ),
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton(
                      onPressed: () => setState(
                        () => q.optionControllers.add(TextEditingController()),
                      ),
                      child: const Text('+ Seçenek ekle'),
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
