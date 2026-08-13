import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/legal/contract_requirement_service.dart';
import '../core/legal/legal_document_renderer.dart';
import '../core/legal/legal_document_types.dart';
import '../core/legal/legal_template_catalog.dart';
import '../core/conduct/contextual_conduct_warning_banner.dart';
import '../core/conduct/contextual_warning_catalog.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';

/// Admin CRM / Super Test → Sözleşme ve Hukuki Kayıt Test Merkezi
class ContractEngineTestCenterScreen extends ConsumerStatefulWidget {
  const ContractEngineTestCenterScreen({super.key});

  @override
  ConsumerState<ContractEngineTestCenterScreen> createState() =>
      _ContractEngineTestCenterScreenState();
}

class _ContractEngineTestCenterScreenState
    extends ConsumerState<ContractEngineTestCenterScreen> {
  bool _busy = false;
  String _log = '';
  String? _lastInstanceId;
  String? _lastHash;
  ContractRequirementDecision? _decision;

  void _append(String msg) {
    setState(() {
      _log = '${DateTime.now().toIso8601String()}\n$msg\n\n$_log';
    });
  }

  Future<void> _call(String name, {Map<String, dynamic>? data}) async {
    setState(() => _busy = true);
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable(name);
      final result = await callable.call(data ?? <String, dynamic>{});
      final map = Map<String, dynamic>.from(result.data as Map? ?? {});
      if (map['documentInstanceId'] != null) {
        _lastInstanceId = map['documentInstanceId']?.toString();
      }
      if (map['documentHash'] != null) {
        _lastHash = map['documentHash']?.toString();
      }
      _append('$name → $map');
    } catch (e) {
      _append('$name HATA: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _diagnoseRequirements() {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    final persona =
        ref.read(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user?.activeTestPersona) ??
        SuperTestPersona.customer;
    final decision = ContractRequirementService.evaluate(
      ContractRequirementRequest(
        userId: user?.uid ?? 'unknown',
        personaRole: persona.actorKey.replaceFirst('supertest:', ''),
        transactionType: 'team_project_payment',
        isTestData: true,
        requiresEarlyPerformance: true,
        teamLegalPartyApproved: true,
        useProductionTemplates: false,
        acceptedDocumentTypes: const {},
      ),
    );
    setState(() => _decision = decision);
    _append(
      'Gereksinim: canContinue=${decision.canContinue}\n'
      'Engeller: ${decision.blockingDocuments.join(', ')}\n'
      'Nedenler:\n${decision.turkishReasons.map((e) => '• $e').join('\n')}',
    );
  }

  void _localHashCheck() {
    final render = LegalDocumentRenderer.renderFromCatalog(
      documentType: LegalDocumentType.cleanzaConstitution,
      data: {'contractDate': DateTime.now().toIso8601String()},
      isTestData: true,
    );
    _append(
      'Yerel İlkeler render: ok=${render.ok} hash=${render.documentHash}\n'
      '${render.missingPlaceholders}',
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final isSuper = SuperTestGate.isEligibleUser(user);
    final persona =
        ref.watch(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user?.activeTestPersona) ??
        SuperTestPersona.customer;
    final runId = SuperTestSession.activeSuperTestRunId ?? '';
    final projectId = SuperTestSession.activeSuperTestParentJobId ?? '';

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Sözleşme ve Hukuki Kayıt Test Merkezi'),
        backgroundColor: AppTheme.backgroundOlive,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            color: Colors.orange.withValues(alpha: 0.12),
            child: Text(
              LegalTemplateCatalog.attorneyReviewBanner,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                fontSize: 12,
              ),
            ),
          ),
          const SizedBox(height: 12),
          _info('Persona', persona.labelTr),
          _info('testRunId', runId.isEmpty ? '(yok)' : runId),
          _info('Proje', projectId.isEmpty ? '(yok)' : projectId),
          _info('Son instance', _lastInstanceId ?? '-'),
          _info(
            'Hash',
            _lastHash == null
                ? '-'
                : (_lastHash!.length >= 12
                      ? _lastHash!.substring(0, 12).toUpperCase()
                      : _lastHash!),
          ),
          if (_decision != null)
            _info(
              'canContinue',
              _decision!.canContinue
                  ? 'evet'
                  : 'hayır — ${_decision!.primaryTurkishReason}',
            ),
          const SizedBox(height: 8),
          const ContextualConductWarningBanner(
            placement: ConductWarningPlacement.additionalWork,
            dense: true,
          ),
          if (_busy) const LinearProgressIndicator(),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _btn('Temiz Sözleşme Testi Başlat', () async {
                await _call(
                  'seedLegalTestTemplates',
                  data: {'isSuperTest': isSuper},
                );
              }),
              _btn('Üyelik Belgelerini Oluştur', () async {
                if (runId.isEmpty) {
                  _append('Aktif testRunId yok. Süper Test çalıştırın.');
                  return;
                }
                await _call(
                  'generateLegalDocumentInstance',
                  data: {
                    'documentType':
                        LegalDocumentType.platformMembershipAgreement,
                    'isTestData': true,
                    'testRunId': runId,
                    'transactionType': 'onboarding',
                    'requiredPartyUserIds': [user?.uid],
                    'placeholderData': {
                      'user.fullName': user?.legalFullName ?? 'Test Kullanıcı',
                      'contractDate': DateTime.now().toIso8601String(),
                    },
                  },
                );
              }),
              _btn('İş Sözleşmesini Oluştur', () async {
                if (runId.isEmpty) {
                  _append('Aktif testRunId yok.');
                  return;
                }
                await _call(
                  'generateLegalDocumentInstance',
                  data: {
                    'documentType': LegalDocumentType.teamProjectAgreement,
                    'isTestData': true,
                    'testRunId': runId,
                    'transactionType': 'team_project',
                    'projectId': projectId.isEmpty ? 'test_project' : projectId,
                    'customerId': user?.uid,
                    'requiredPartyUserIds': [user?.uid],
                    'placeholderData': {
                      'customer.fullName':
                          user?.legalFullName ?? 'Test Müşteri',
                      'team.legalPartyName': 'Cleanza Süper Test Ekibi',
                      'project.projectId': projectId.isEmpty
                          ? 'test_project'
                          : projectId,
                      'offer.customerTotal': '12500.00',
                      'materialResponsibility': 'Müşteri',
                      'estimatedDuration': '14 gün',
                      'contractDate': DateTime.now().toIso8601String(),
                    },
                  },
                );
              }),
              _btn('Müşteri Olarak Kabul Et', () async {
                if (_lastInstanceId == null || _lastHash == null) {
                  _append('Önce belge oluşturun.');
                  return;
                }
                await _call(
                  'acceptLegalDocument',
                  data: {
                    'documentInstanceId': _lastInstanceId,
                    'documentHash': _lastHash,
                    'action': 'accept',
                  },
                );
              }),
              _btn('Erken İfa Talebi Oluştur', () async {
                if (runId.isEmpty) return;
                await _call(
                  'generateLegalDocumentInstance',
                  data: {
                    'documentType': LegalDocumentType.earlyPerformanceRequest,
                    'isTestData': true,
                    'testRunId': runId,
                    'requiredPartyUserIds': [user?.uid],
                    'placeholderData': {
                      'customer.fullName': user?.legalFullName ?? 'Test',
                      'project.projectId': projectId.isEmpty
                          ? 'test_project'
                          : projectId,
                      'requestedStartDate': DateTime.now().toIso8601String(),
                      'contractDate': DateTime.now().toIso8601String(),
                    },
                  },
                );
              }),
              _btn('Değişiklik Emri Oluştur', () async {
                if (runId.isEmpty) return;
                await _call(
                  'createContractChangeOrder',
                  data: {
                    'isTestData': true,
                    'testRunId': runId,
                    'projectId': projectId.isEmpty ? 'test_project' : projectId,
                    'changeType': 'scope',
                    'changeReason': 'Gizli durum — ek kırma işi',
                    'oldPriceSnapshot': {'total': 12500},
                    'newPriceSnapshot': {'total': 14800},
                    'requiredPartyUserIds': [user?.uid],
                  },
                );
              }),
              _btn('OTP Kabul Kaydı Oluştur', () async {
                if (runId.isEmpty) return;
                await _call(
                  'generateLegalDocumentInstance',
                  data: {
                    'documentType': LegalDocumentType.otpAcceptanceRecord,
                    'isTestData': true,
                    'testRunId': runId,
                    'requiredPartyUserIds': [user?.uid],
                    'placeholderData': {
                      'customer.fullName': user?.legalFullName ?? 'Test',
                      'project.projectId': projectId.isEmpty
                          ? 'test_project'
                          : projectId,
                      'workPackage.title': 'Fayans',
                      'otpTransactionId': 'otp_tx_test_$runId',
                      'contractDate': DateTime.now().toIso8601String(),
                    },
                  },
                );
              }),
              _btn('Final Teslim Belgesi Oluştur', () async {
                if (runId.isEmpty) return;
                await _call(
                  'generateLegalDocumentInstance',
                  data: {
                    'documentType': LegalDocumentType.finalDeliveryRecord,
                    'isTestData': true,
                    'testRunId': runId,
                    'requiredPartyUserIds': [user?.uid],
                    'placeholderData': {
                      'customer.fullName': user?.legalFullName ?? 'Test',
                      'project.projectId': projectId.isEmpty
                          ? 'test_project'
                          : projectId,
                      'offer.customerTotal': '14800.00',
                      'contractDate': DateTime.now().toIso8601String(),
                    },
                  },
                );
              }),
              _btn('Uyuşmazlık Dosyası Oluştur', () async {
                if (runId.isEmpty) return;
                await _call(
                  'createLegalDisputeCase',
                  data: {
                    'isTestData': true,
                    'testRunId': runId,
                    'projectId': projectId.isEmpty ? 'test_project' : projectId,
                    'customerId': user?.uid,
                    'customerClaim': 'Test uyuşmazlık iddiası',
                    'relatedDocumentInstanceIds': _lastInstanceId != null
                        ? [_lastInstanceId]
                        : [],
                  },
                );
              }),
              _btn('Belge Hash’ini Doğrula', () async {
                if (_lastInstanceId == null) {
                  _append('Instance yok.');
                  return;
                }
                await _call(
                  'verifyLegalDocumentHash',
                  data: {'documentInstanceId': _lastInstanceId},
                );
              }),
              _btn('Kabul Neden Tamamlanmadı?', _diagnoseRequirements),
              _btn('Yerel Render / Hash', _localHashCheck),
              _btn('Test Hukuki Verilerini Temizle', () async {
                if (runId.isEmpty) {
                  _append('testRunId yok.');
                  return;
                }
                await _call('cleanupLegalTestData', data: {'testRunId': runId});
                setState(() {
                  _lastInstanceId = null;
                  _lastHash = null;
                });
              }),
            ],
          ),
          const SizedBox(height: 16),
          const Text(
            'Günlük',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          SelectableText(
            _log.isEmpty ? 'Henüz işlem yok.' : _log,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 12,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _info(String k, String v) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Text(
      '$k: $v',
      style: TextStyle(
        color: AppTheme.textCream.withValues(alpha: 0.85),
        fontSize: 13,
      ),
    ),
  );

  Widget _btn(String label, VoidCallback onPressed) => ElevatedButton(
    onPressed: _busy ? null : onPressed,
    style: ElevatedButton.styleFrom(
      backgroundColor: const Color(0xFF3D4F3C),
      foregroundColor: AppTheme.accentMustard,
    ),
    child: Text(label, style: const TextStyle(fontSize: 12)),
  );
}
