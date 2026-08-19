import 'dart:async';

import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/discovery/discovery_answer_utils.dart';
import '../core/discovery/discovery_canonical_validator.dart';
import '../core/discovery/discovery_field.dart';
import '../core/discovery/discovery_form_schemas.dart';
import '../core/discovery/discovery_inspection_state.dart';
import '../core/discovery/discovery_inspection_steps.dart';
import '../core/discovery/discovery_inspection_validator.dart';
import '../core/discovery/discovery_media_step_logic.dart';
import '../core/discovery/discovery_trade_catalog.dart';
import '../core/marketplace/discovery_flow_constants.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../services/discovery_flow_service.dart';
import '../services/discovery_media_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/discovery/discovery_field_editor.dart';
import '../widgets/discovery/discovery_media_group_widget.dart';
import '../widgets/discovery/discovery_trade_field_inputs.dart';
import 'crm/widgets/crm_dashboard_widgets.dart';
import 'provider_job_detail_screen.dart';

class ProviderDiscoveryActiveScreen extends ConsumerStatefulWidget {
  const ProviderDiscoveryActiveScreen({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<ProviderDiscoveryActiveScreen> createState() =>
      _ProviderDiscoveryActiveScreenState();
}

class _ProviderDiscoveryActiveScreenState
    extends ConsumerState<ProviderDiscoveryActiveScreen> {
  late DiscoveryInspectionState _state;
  late DiscoveryFormSchema _schema;
  bool _initialized = false;
  bool _busy = false;
  bool _stepBlockedWarning = false;
  Map<String, String> _fieldErrors = {};
  Timer? _draftDebounce;
  String? _highlightMediaGroupId;

  final Map<String, TextEditingController> _controllers = {};
  final Map<String, FocusNode> _focusNodes = {};
  final Map<String, GlobalKey> _fieldKeys = {};
  final ScrollController _scrollController = ScrollController();

  /// Job stream rebuild'lerinden formu korumak için ilk yüklenen job.
  JobCard? _cachedJob;

  @override
  void initState() {
    super.initState();
    _state = DiscoveryInspectionState();
    _schema = DiscoveryFormSchemas.discoveryTadilat;
    _loadDraft();
  }

  @override
  void dispose() {
    _draftDebounce?.cancel();
    _scrollController.dispose();
    for (final c in _controllers.values) {
      c.dispose();
    }
    for (final f in _focusNodes.values) {
      f.dispose();
    }
    super.dispose();
  }

  TextEditingController _controllerFor(String fieldId, [String? initial]) {
    return _controllers.putIfAbsent(
      fieldId,
      () => TextEditingController(text: initial ?? ''),
    );
  }

  FocusNode _focusFor(String fieldId) {
    return _focusNodes.putIfAbsent(fieldId, FocusNode.new);
  }

  GlobalKey _keyFor(String fieldId) {
    return _fieldKeys.putIfAbsent(fieldId, GlobalKey.new);
  }

  void _syncControllersFromAnswers() {
    for (final field in _schema.fields) {
      if (field.type != DiscoveryFieldType.text &&
          field.type != DiscoveryFieldType.textarea &&
          field.type != DiscoveryFieldType.number) {
        continue;
      }
      final existing = _state.formAnswers[field.id];
      final text = existing?.toString() ?? '';
      final c = _controllerFor(field.id, text);
      if (c.text != text && !(_focusNodes[field.id]?.hasFocus ?? false)) {
        c.text = text;
      }
    }
  }

  Future<void> _loadDraft() async {
    final draft = await DiscoveryFlowService().loadInspectionDraft(
      widget.jobId,
    );
    if (!mounted) return;
    if (draft != null) {
      setState(() {
        _state = draft;
        if (draft.schemaId != null) {
          _schema = DiscoveryFormSchemas.resolve(draft.schemaId);
        }
        _state.formAnswers = DiscoveryAnswerUtils.normalizeAnswers(
          _state.formAnswers,
          _schema.fields,
        );
        _syncControllersFromAnswers();
        _initialized = true;
      });
    } else {
      setState(() => _initialized = true);
    }
    await _hydrateMediaFromStorage();
  }

  /// Merge Firestore proof_media into local state so returning to a step
  /// keeps previously uploaded (including test) media.
  Future<void> _hydrateMediaFromStorage() async {
    try {
      final remote = await DiscoveryMediaService().fetchDiscoveryMedia(
        widget.jobId,
      );
      if (!mounted || remote.isEmpty) return;
      setState(() {
        for (final item in remote) {
          final local = DiscoveryMediaService.toLocalMap(item);
          final groupId = DiscoveryMediaStepLogic.normalizeGroupId(
            item.groupId,
          );
          if (groupId.isEmpty) continue;
          final existing = _state.mediaByGroup[groupId] ?? const [];
          final mid = item.mediaId;
          final already = existing.any(
            (m) => (m['mediaId']?.toString() ?? '') == mid,
          );
          if (!already) {
            DiscoveryMediaStepLogic.upsertMediaItem(
              _state.mediaByGroup,
              groupId,
              local,
            );
          }
        }
      });
    } catch (e) {
      debugPrint('DISCOVERY_MEDIA_HYDRATE_SKIP: $e');
    }
  }

  void _initSchemaForJob(JobCard job) {
    if (_state.schemaId != null) return;
    _schema = DiscoveryFormSchemas.resolveForJob(job);
    _state.schemaId = _schema.schemaId;
    if (_state.selectedTrades.isEmpty && _schema.defaultTradeKeys.isNotEmpty) {
      for (final key in _schema.defaultTradeKeys) {
        final opt = DiscoveryTradeCatalog.byKey(key);
        if (opt != null) {
          _state.selectedTrades.add(
            SelectedDiscoveryTrade(
              tradeKey: opt.tradeKey,
              label: opt.label,
              categoryName: opt.categoryName,
              priority: _state.selectedTrades.length + 1,
            ),
          );
        }
      }
    }
    if (_state.formAnswers['work_sequence_notes'] == null) {
      final seq = DiscoveryTradeCatalog.defaultSequenceForSchema(
        _schema.schemaId,
      );
      _state.formAnswers['work_sequence_notes'] = seq.join('\n');
      _controllerFor('work_sequence_notes', seq.join('\n'));
    }
  }

  void _onFieldChanged(String fieldId, dynamic value) {
    setState(() {
      _state.formAnswers[fieldId] = value;
      if (DiscoveryAnswerUtils.isAnswered(
        _schema.fields.firstWhere(
          (f) => f.id == fieldId,
          orElse: () => DiscoveryField(
            id: fieldId,
            label: fieldId,
            type: DiscoveryFieldType.text,
          ),
        ),
        value,
      )) {
        _fieldErrors.remove(fieldId);
      }

      if (_stepBlockedWarning) {
        final step = DiscoveryInspectionStep.fromIndex(_state.currentStepIndex);
        final validation = _validateStep(step);
        if (validation.isValid) {
          _stepBlockedWarning = false;
          _fieldErrors = {};
        } else {
          _fieldErrors = Map<String, String>.from(validation.missingFieldIds);
        }
      }
    });
    _scheduleDebouncedDraftSave();
  }

  void _scheduleDebouncedDraftSave() {
    _draftDebounce?.cancel();
    _draftDebounce = Timer(const Duration(milliseconds: 700), () async {
      final uid = ref.read(currentUserProvider).valueOrNull?.uid;
      if (uid == null || !mounted) return;
      final profile = ref.read(userStreamProvider(uid)).valueOrNull;
      if (profile != null) {
        await _saveDraft(profile, silent: true);
      }
    });
  }

  DiscoveryValidationResult _validateStep(DiscoveryInspectionStep step) {
    if (step == DiscoveryInspectionStep.executionModelBriefing) {
      _syncExecutionModelAnswers();
    }
    return DiscoveryInspectionValidator.validateStep(
      schema: _schema,
      step: step,
      answers: _state.formAnswers,
      selectedTrades: _state.selectedTrades,
      mediaByGroup: _state.mediaByGroup,
    );
  }

  void _syncExecutionModelAnswers() {
    _state.formAnswers['stepByStepExplained'] = _state.stepByStepExplained;
    _state.formAnswers['teamModelExplained'] = _state.teamModelExplained;
    _state.formAnswers['paymentDifferenceExplained'] =
        _state.paymentDifferenceExplained;
    _state.formAnswers['customerWillChooseInApp'] =
        _state.customerWillChooseInApp;
    _state.formAnswers['executionModelOperatorNote'] =
        _state.executionModelOperatorNote;
  }

  List<Widget> _buildExecutionModelBriefingStep() {
    Widget check({
      required String title,
      required bool value,
      required ValueChanged<bool> onChanged,
    }) {
      return CheckboxListTile(
        value: value,
        activeColor: AppTheme.accentMustard,
        title: Text(
          title,
          style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
        ),
        controlAffinity: ListTileControlAffinity.leading,
        onChanged: (v) {
          setState(() => onChanged(v == true));
          _syncExecutionModelAnswers();
          _scheduleDebouncedDraftSave();
        },
      );
    }

    return [
      const Text(
        'Çalışma Modeli Bilgilendirmesi',
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w700,
          fontSize: 15,
        ),
      ),
      const SizedBox(height: 8),
      const Text(
        'Operatör modeli müşteri adına seçemez. Aşağıdaki açıklamaları '
        'müşteriye yaptığınızı onaylayın.',
        style: TextStyle(color: AppTheme.textCream, height: 1.4, fontSize: 13),
      ),
      const SizedBox(height: 8),
      check(
        title: 'Adım adım çalışma modeli müşteriye açıklandı.',
        value: _state.stepByStepExplained,
        onChanged: (v) => _state.stepByStepExplained = v,
      ),
      check(
        title: 'Ekibe devretme modeli müşteriye açıklandı.',
        value: _state.teamModelExplained,
        onChanged: (v) => _state.teamModelExplained = v,
      ),
      check(
        title: 'Ayrı teklif ve ödeme yapıları müşteriye açıklandı.',
        value: _state.paymentDifferenceExplained,
        onChanged: (v) => _state.paymentDifferenceExplained = v,
      ),
      check(
        title: 'Müşterinin nihai seçimi uygulama üzerinden yapacağı açıklandı.',
        value: _state.customerWillChooseInApp,
        onChanged: (v) => _state.customerWillChooseInApp = v,
      ),
      const SizedBox(height: 8),
      TextField(
        controller: _controllerFor(
          'executionModelOperatorNote',
          _state.executionModelOperatorNote,
        ),
        maxLines: 4,
        style: const TextStyle(color: AppTheme.textCream),
        decoration: const InputDecoration(
          labelText: 'Müşteriye yapılan açıklama',
          labelStyle: TextStyle(color: AppTheme.secondaryGrey),
          alignLabelWithHint: true,
        ),
        onChanged: (v) {
          _state.executionModelOperatorNote = v;
          _syncExecutionModelAnswers();
          _scheduleDebouncedDraftSave();
        },
      ),
    ];
  }

  void _scrollToFirstMissing(DiscoveryValidationResult validation) {
    final firstId = validation.missingFieldIds.keys.isEmpty
        ? null
        : validation.missingFieldIds.keys.first;
    if (firstId == null) return;
    final ctx = _fieldKeys[firstId]?.currentContext;
    if (ctx != null) {
      Scrollable.ensureVisible(
        ctx,
        duration: const Duration(milliseconds: 280),
        alignment: 0.1,
        curve: Curves.easeOut,
      );
    }
  }

  Future<void> _tryAdvanceStep(UserModel? provider) async {
    final step = DiscoveryInspectionStep.fromIndex(_state.currentStepIndex);
    final validation = _validateStep(step);
    if (!validation.isValid) {
      setState(() {
        _fieldErrors = Map<String, String>.from(validation.missingFieldIds);
        _stepBlockedWarning = true;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _scrollToFirstMissing(validation);
      });
      showThemedSnackBar(
        context,
        DiscoveryInspectionValidator.stepBlockedMessage,
        type: FeedbackType.error,
      );
      return;
    }
    setState(() {
      _fieldErrors = {};
      _stepBlockedWarning = false;
    });
    if (provider != null) {
      await _saveDraft(provider, silent: true);
    }
    if (!mounted) return;
    setState(() => _state.currentStepIndex = step.stepIndex + 1);
  }

  @override
  Widget build(BuildContext context) {
    final jobAsync = ref.watch(jobByIdProvider(widget.jobId));
    final uid = ref.watch(currentUserProvider).valueOrNull?.uid ?? '';
    final profileAsync = uid.isEmpty
        ? null
        : ref.watch(userStreamProvider(uid));

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.discoveryOperator,
        title: 'Saha Keşif Görevi',
      ),
      body: !_initialized
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            )
          : jobAsync.when(
              loading: () => _cachedJob == null
                  ? const Center(
                      child: CircularProgressIndicator(
                        color: AppTheme.accentMustard,
                      ),
                    )
                  : _buildBody(_cachedJob!, profileAsync?.valueOrNull),
              error: (_, __) => Center(
                child: CrmQueryErrorCard(
                  queryName: 'Keşif işi',
                  error: '',
                  onRetry: () => ref.invalidate(jobByIdProvider(widget.jobId)),
                ),
              ),
              data: (job) {
                if (job == null) {
                  return const Center(
                    child: CrmEmptyState(message: 'Kayıt bulunamadı.'),
                  );
                }
                final status = JobStatusMapper.normalize(job.firestoreStatus);
                final formAllowed =
                    status == JobStatusValue.discoveryInProgress ||
                    status ==
                        DiscoveryFlowConstants.statusDiscoveryInProgress ||
                    status == JobStatusValue.discoveryOperatorArrived ||
                    status ==
                        DiscoveryFlowConstants.statusDiscoveryOperatorArrived;
                if (!formAllowed) {
                  WidgetsBinding.instance.addPostFrameCallback((_) {
                    if (!mounted) return;
                    Navigator.of(context).pushReplacement(
                      MaterialPageRoute(
                        builder: (_) => ProviderJobDetailScreen(
                          jobId: job.id,
                          activeJobMode: true,
                        ),
                      ),
                    );
                  });
                  return const Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  );
                }
                _cachedJob = job;
                _initSchemaForJob(job);
                return _buildBody(job, profileAsync?.valueOrNull);
              },
            ),
    );
  }

  Widget _buildBody(JobCard job, UserModel? provider) {
    final step = DiscoveryInspectionStep.fromIndex(_state.currentStepIndex);
    final requiredCount = DiscoveryInspectionValidator.countRequiredForStep(
      _schema,
      step,
      _state.formAnswers,
    );
    final completedCount = DiscoveryInspectionValidator.countCompletedForStep(
      _schema,
      step,
      _state.formAnswers,
      selectedTrades: _state.selectedTrades,
      mediaByGroup: _state.mediaByGroup,
    );

    return Column(
      children: [
        _buildProgressHeader(step, requiredCount, completedCount),
        Expanded(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 820),
              child: ListView(
                controller: _scrollController,
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 140),
                children: [
                  if (_schema.legalWarning != null) ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Colors.orange.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: Colors.orange.withValues(alpha: 0.4),
                        ),
                      ),
                      child: Text(
                        _schema.legalWarning!,
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (_stepBlockedWarning &&
                      step !=
                          DiscoveryInspectionStep.executionModelBriefing) ...[
                    _buildStepBlockedBanner(),
                    const SizedBox(height: 12),
                  ],
                  ..._buildStepContent(job, step),
                ],
              ),
            ),
          ),
        ),
        _buildBottomBar(job, provider, step),
      ],
    );
  }

  Widget _buildStepBlockedBanner() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.orange.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.orangeAccent.withValues(alpha: 0.45)),
      ),
      child: const Text(
        DiscoveryInspectionValidator.stepBlockedMessage,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
          fontSize: 13,
        ),
      ),
    );
  }

  Widget _buildProgressHeader(
    DiscoveryInspectionStep step,
    int requiredCount,
    int completedCount,
  ) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      color: AppTheme.surfaceOlive,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Adım ${step.stepIndex + 1}/${DiscoveryInspectionStep.totalSteps}',
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  step.title,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: (step.stepIndex + 1) / 12,
            color: AppTheme.accentMustard,
            backgroundColor: AppTheme.secondaryGrey.withValues(alpha: 0.3),
          ),
          if (requiredCount > 0) ...[
            const SizedBox(height: 6),
            Text(
              'Zorunlu alan: $completedCount / $requiredCount tamamlandı',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.8),
                fontSize: 12,
              ),
            ),
          ],
        ],
      ),
    );
  }

  List<Widget> _buildStepContent(JobCard job, DiscoveryInspectionStep step) {
    switch (step) {
      case DiscoveryInspectionStep.taskSummary:
        return [
          _infoRow('Kategori', job.category),
          _infoRow('Hizmet', job.serviceName ?? '—'),
          _infoRow('Şema', _schema.title),
          _infoRow('Konum', '${job.city ?? "—"} / ${job.district ?? "—"}'),
          _infoRow('Açıklama', job.description),
          _infoRow('Müşteri medyası', '${job.resolvedMediaCount} dosya'),
        ];
      case DiscoveryInspectionStep.addressAccess:
      case DiscoveryInspectionStep.customerInterview:
      case DiscoveryInspectionStep.generalArea:
      case DiscoveryInspectionStep.categorySpecific:
      case DiscoveryInspectionStep.measurements:
      case DiscoveryInspectionStep.riskMaterials:
      case DiscoveryInspectionStep.reportSummary:
      case DiscoveryInspectionStep.workSequence:
        return _schema
            .fieldsForStep(step)
            .where((f) => f.isVisible(_state.formAnswers))
            .map((field) {
              final isText =
                  field.type == DiscoveryFieldType.text ||
                  field.type == DiscoveryFieldType.textarea ||
                  field.type == DiscoveryFieldType.number;
              final initial = _state.formAnswers[field.id]?.toString() ?? '';
              return DiscoveryFieldEditor(
                key: ValueKey('field_${field.id}'),
                fieldKey: _keyFor(field.id),
                field: field,
                value: _state.formAnswers[field.id],
                errorText: _fieldErrors[field.id],
                textController: isText
                    ? _controllerFor(field.id, initial)
                    : null,
                focusNode: isText ? _focusFor(field.id) : null,
                onChanged: (v) => _onFieldChanged(field.id, v),
              );
            })
            .toList();
      case DiscoveryInspectionStep.photoVideo:
        final reqs = DiscoveryMediaStepLogic.visibleRequirements(
          _state.formAnswers,
        );
        final mediaValid = DiscoveryMediaStepLogic.isStepValid(
          _state.formAnswers,
          _state.mediaByGroup,
        );
        final missing = mediaValid
            ? const <String>[]
            : DiscoveryMediaStepLogic.missingMessages(
                _state.formAnswers,
                _state.mediaByGroup,
              );
        return [
          if (missing.isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: Colors.orange.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: Colors.orangeAccent.withValues(alpha: 0.4),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Eksik medya alanları:',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  ...missing.map(
                    (m) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        '• $m',
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          for (final req in reqs)
            DiscoveryMediaGroupWidget(
              key: _keyFor('media_${req.id}'),
              jobId: widget.jobId,
              groupId: req.id,
              label: req.label,
              minPhotos: req.requiredCount,
              videoOptional:
                  DiscoveryFormSchemas.mediaGroups[req.id]?['videoOptional'] ==
                  true,
              required: req.isRequired,
              items: _state.mediaByGroup[req.id] ?? const [],
              stepId: DiscoveryInspectionStep.photoVideo.name,
              testRunId: job.testRunId,
              actorKey: SuperTestSession.activePersona?.actorKey,
              errorText:
                  (!mediaValid &&
                      req.isRequired &&
                      !DiscoveryMediaStepLogic.isGroupComplete(
                        req,
                        _state.mediaByGroup,
                      ))
                  ? 'Bu grup için fotoğraf zorunludur.'
                  : null,
              highlight: _highlightMediaGroupId == req.id,
              onMediaAdded: (item) {
                setState(() {
                  DiscoveryMediaStepLogic.upsertMediaItem(
                    _state.mediaByGroup,
                    req.id,
                    item,
                  );
                  if (DiscoveryMediaStepLogic.isStepValid(
                    _state.formAnswers,
                    _state.mediaByGroup,
                  )) {
                    _stepBlockedWarning = false;
                    _fieldErrors = {};
                    _highlightMediaGroupId = null;
                  }
                });
                _scheduleDebouncedDraftSave();
              },
            ),
        ];
      case DiscoveryInspectionStep.requiredTrades:
        return [
          const Text(
            'Gerekli Usta Kategorileri',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 8),
          if (_stepBlockedWarning && _state.selectedTrades.isEmpty) ...[
            const Text(
              DiscoveryInspectionValidator.fieldRequiredMessage,
              style: TextStyle(color: Colors.orangeAccent, fontSize: 12),
            ),
            const SizedBox(height: 8),
          ],
          ...DiscoveryTradeCatalog.uniqueOptions().map((opt) {
            final selected = _state.selectedTrades.any(
              (t) => t.tradeKey == opt.tradeKey && t.label == opt.label,
            );
            SelectedDiscoveryTrade? trade;
            if (selected) {
              trade = _state.selectedTrades.firstWhere(
                (t) => t.tradeKey == opt.tradeKey && t.label == opt.label,
              );
            }
            return Card(
              key: ValueKey('trade_${opt.tradeKey}_${opt.label}'),
              color: AppTheme.surfaceOlive,
              child: Column(
                children: [
                  CheckboxListTile(
                    value: selected,
                    activeColor: AppTheme.accentMustard,
                    title: Text(
                      opt.label,
                      style: const TextStyle(color: AppTheme.textCream),
                    ),
                    onChanged: (v) {
                      setState(() {
                        if (v == true) {
                          _state.selectedTrades.add(
                            SelectedDiscoveryTrade(
                              tradeKey: opt.tradeKey,
                              label: opt.label,
                              categoryName: opt.categoryName,
                              priority: _state.selectedTrades.length + 1,
                            ),
                          );
                        } else {
                          _state.selectedTrades.removeWhere(
                            (t) =>
                                t.tradeKey == opt.tradeKey &&
                                t.label == opt.label,
                          );
                        }
                      });
                      _scheduleDebouncedDraftSave();
                    },
                  ),
                  if (selected && trade != null)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                      child: DiscoveryTradeFieldInputs(
                        key: ValueKey(
                          'trade_inputs_${opt.tradeKey}_${opt.label}',
                        ),
                        trade: trade,
                        descriptionError: _tradeDescriptionError(trade),
                        priorityError: _tradePriorityError(trade),
                        onChanged: () {
                          setState(() {
                            if (_stepBlockedWarning) {
                              final v = _validateStep(step);
                              if (v.isValid) {
                                _stepBlockedWarning = false;
                                _fieldErrors = {};
                              }
                            }
                          });
                          _scheduleDebouncedDraftSave();
                        },
                      ),
                    ),
                ],
              ),
            );
          }),
        ];
      case DiscoveryInspectionStep.executionModelBriefing:
        _syncExecutionModelAnswers();
        final validation = DiscoveryInspectionValidator.validate(
          schema: _schema,
          answers: _state.formAnswers,
          selectedTrades: _state.selectedTrades,
          mediaByGroup: _state.mediaByGroup,
        );
        return [
          ..._buildExecutionModelBriefingStep(),
          const SizedBox(height: 16),
          const Divider(color: AppTheme.secondaryGrey),
          const SizedBox(height: 8),
          Text(
            validation.isValid
                ? 'Tüm zorunlu alanlar tamam. Raporu gönderebilirsiniz.'
                : DiscoveryInspectionStep.submitBlockedMessage,
            style: TextStyle(
              color: validation.isValid
                  ? Colors.greenAccent
                  : Colors.orangeAccent,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 12),
          if (!validation.isValid) _buildGroupedValidationErrors(validation),
        ];
    }
  }

  String? _tradeDescriptionError(SelectedDiscoveryTrade trade) {
    if (!_stepBlockedWarning) return null;
    if (trade.description.trim().isEmpty) {
      return DiscoveryInspectionValidator.fieldRequiredMessage;
    }
    return null;
  }

  String? _tradePriorityError(SelectedDiscoveryTrade trade) {
    if (!_stepBlockedWarning) return null;
    if (trade.priority < 1) {
      return DiscoveryInspectionValidator.fieldRequiredMessage;
    }
    return null;
  }

  Widget _buildGroupedValidationErrors(DiscoveryValidationResult validation) {
    final grouped = validation.groupedByStepTitle();
    if (grouped.isEmpty) return const SizedBox.shrink();

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.red.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.redAccent.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            validation.turkishExplanation.isNotEmpty
                ? validation.turkishExplanation
                : 'Eksik zorunlu alanlar',
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          for (final entry in grouped.entries) ...[
            Text(
              entry.key,
              style: const TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w600,
                fontSize: 13,
              ),
            ),
            const SizedBox(height: 4),
            ...entry.value.toSet().map(
              (label) => Padding(
                padding: const EdgeInsets.only(left: 8, bottom: 4),
                child: Text(
                  '• Eksik: $label',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 12.5,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
          if (validation.firstMissingStepIndex != null) ...[
            const SizedBox(height: 4),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () => _goToMissingRequirement(validation),
                icon: const Icon(Icons.arrow_forward),
                label: const Text(DiscoveryInspectionStep.goToMissingStepLabel),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.primaryOlive,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  void _goToMissingRequirement(DiscoveryValidationResult validation) {
    final stepIndex = validation.firstMissingStepIndex;
    if (stepIndex == null) return;
    setState(() {
      _state.currentStepIndex = stepIndex;
      _stepBlockedWarning = true;
      _highlightMediaGroupId = validation.firstMissingMediaGroupId;
      _fieldErrors = Map<String, String>.from(validation.missingFieldIds);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final groupId = validation.firstMissingMediaGroupId;
      if (groupId != null) {
        final key = _fieldKeys['media_$groupId'];
        final ctx = key?.currentContext;
        if (ctx != null) {
          Scrollable.ensureVisible(
            ctx,
            duration: const Duration(milliseconds: 350),
            alignment: 0.15,
          );
        }
      }
    });
    _scheduleDebouncedDraftSave();
  }

  Widget _buildBottomBar(
    JobCard job,
    UserModel? provider,
    DiscoveryInspectionStep step,
  ) {
    final stepValid = _validateStep(step).isValid;
    final canContinue = step.stepIndex >= 11
        ? true
        : step == DiscoveryInspectionStep.photoVideo
        ? stepValid
        : true;

    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          border: Border(
            top: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
            ),
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_busy)
              const LinearProgressIndicator(color: AppTheme.accentMustard),
            Row(
              children: [
                if (step.stepIndex > 0)
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                              _fieldErrors = {};
                              _stepBlockedWarning = false;
                              _state.currentStepIndex = step.stepIndex - 1;
                            }),
                      child: const Text('Geri'),
                    ),
                  ),
                if (step.stepIndex > 0) const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy || provider == null
                        ? null
                        : () => _saveDraft(provider),
                    child: const Text('Taslak Kaydet'),
                  ),
                ),
                const SizedBox(width: 8),
                if (step.stepIndex < 11)
                  Expanded(
                    child: ElevatedButton(
                      onPressed: _busy
                          ? null
                          : () {
                              if (step == DiscoveryInspectionStep.photoVideo &&
                                  !stepValid) {
                                setState(() => _stepBlockedWarning = true);
                                showThemedSnackBar(
                                  context,
                                  DiscoveryInspectionValidator
                                      .stepBlockedMessage,
                                  type: FeedbackType.error,
                                );
                                return;
                              }
                              _tryAdvanceStep(provider);
                            },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: canContinue
                            ? AppTheme.accentMustard
                            : AppTheme.secondaryGrey,
                        foregroundColor: AppTheme.backgroundOlive,
                      ),
                      child: const Text('Devam Et'),
                    ),
                  )
                else
                  Expanded(
                    child: ElevatedButton(
                      onPressed: _busy || provider == null
                          ? null
                          : () => _submit(job, provider),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: AppTheme.backgroundOlive,
                      ),
                      child: const Text('Raporu Gönder'),
                    ),
                  ),
              ],
            ),
            if (step.stepIndex == 0 && provider != null) ...[
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: _busy ? null : () => _start(job, provider),
                  child: const Text('Keşfe Başladım'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _infoRow(String label, String value) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: RichText(
      text: TextSpan(
        style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
        children: [
          TextSpan(
            text: '$label: ',
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
          TextSpan(text: value),
        ],
      ),
    ),
  );

  Future<void> _start(JobCard job, UserModel provider) async {
    setState(() => _busy = true);
    try {
      await DiscoveryFlowService().startDiscoveryInspection(
        jobId: job.id,
        operatorId: provider.uid,
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          'Keşif başlatıldı.',
          type: FeedbackType.success,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveDraft(UserModel provider, {bool silent = false}) async {
    if (!silent) setState(() => _busy = true);
    try {
      final draft = _state.toDraftMap();
      draft['schemaId'] = _schema.schemaId;
      await DiscoveryFlowService().saveDiscoveryReportDraft(
        jobId: widget.jobId,
        operatorId: provider.uid,
        draft: draft,
      );
      if (mounted && !silent) {
        showThemedSnackBar(
          context,
          DiscoveryInspectionStep.draftSavedMessage,
          type: FeedbackType.success,
        );
      }
    } finally {
      if (mounted && !silent) setState(() => _busy = false);
    }
  }

  Future<void> _submit(JobCard job, UserModel provider) async {
    _syncExecutionModelAnswers();
    final validation = DiscoveryInspectionValidator.validate(
      schema: _schema,
      answers: _state.formAnswers,
      selectedTrades: _state.selectedTrades,
      mediaByGroup: _state.mediaByGroup,
      discoveryId: job.id,
    );
    if (!validation.isValid) {
      setState(() {
        _fieldErrors = Map<String, String>.from(validation.missingFieldIds);
        _stepBlockedWarning = true;
      });
      showThemedSnackBar(
        context,
        validation.turkishExplanation.isNotEmpty
            ? validation.turkishExplanation
            : DiscoveryInspectionStep.submitBlockedMessage,
        type: FeedbackType.error,
      );
      // Stay on the final step if already there (its own validation errors
      // render inline); otherwise jump to whichever earlier step is missing
      // required fields.
      if (_state.currentStepIndex ==
          DiscoveryInspectionStep.executionModelBriefing.stepIndex) {
        setState(() {});
      } else if (validation.firstMissingStepIndex != null) {
        _goToMissingRequirement(validation);
      }
      return;
    }

    setState(() => _busy = true);
    try {
      final report = _state.buildReportPayload(
        operatorId: provider.uid,
        operatorName:
            provider.publicDisplayName ?? provider.displayName ?? 'Operatör',
        schema: _schema,
      );
      report['mediaManifest'] =
          DiscoveryCanonicalValidator.mediaManifestForBackend(
            answers: _state.formAnswers,
            mediaByGroup: _state.mediaByGroup,
          );
      await DiscoveryFlowService().submitDiscoveryReport(
        jobId: job.id,
        provider: provider,
        report: report,
      );
      if (mounted) {
        showThemedSnackBar(
          context,
          'Keşif raporu gönderildi.',
          type: FeedbackType.success,
        );
        Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          e.toString().replaceFirst('Exception: ', ''),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
