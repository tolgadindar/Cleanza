import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../pricing/discovery_pricing.dart';
import '../theme/app_theme.dart';
import 'job_flow_decision_service.dart';
import 'request_type.dart';

/// Keşif / proje gerektiren iş oluşturmadan önce müşteri onayı.
class DiscoveryPreCreateConfirm {
  DiscoveryPreCreateConfirm._();

  /// true = Keşif Talebi Oluştur, false = Bilgileri Düzenle / iptal.
  static Future<bool> show(
    BuildContext context, {
    required JobFlowDecision decision,
    bool customerDeclinedDiscovery = false,
  }) async {
    final isProject =
        decision.requiresProject || decision.requestType == RequestType.project;
    final tier = decision.discoveryTier;
    final pricing = tier == null ? null : CleanzaDiscoveryPricing.compute(tier);
    final reasons = decision.customerExplanation.isNotEmpty
        ? decision.customerExplanation
        : (isProject
              ? const [
                  'Birden fazla usta kategorisi gerekiyor.',
                  'İşler belirli sırayla yapılmalı.',
                  'Yerinde ölçüm gerekiyor.',
                ]
              : const [
                  'Yerinde ölçüm ve iş planı gerektiren kapsamlı bir çalışmadır.',
                ]);

    final title = isProject
        ? 'Bu Talep Proje Olarak Planlanacak'
        : 'Bu İş İçin Saha Keşfi Gerekiyor';
    final lead = isProject
        ? 'Verdiğiniz bilgilere göre bu çalışma birden fazla uzmanlık ve '
              'sıralı iş aşaması gerektiriyor.'
        : 'Verdiğiniz bilgilere göre bu iş, yerinde ölçüm ve iş planı '
              'gerektiren kapsamlı bir çalışmadır.';
    final processTitle = isProject ? 'Süreç' : 'Süreç';
    final processSteps = isProject
        ? const [
            '1. Keşif operatörleri talebinizi inceleyecek.',
            '2. Operatörünüzü seçeceksiniz.',
            '3. Keşif ücreti operatör seçiminden sonra ödenecek.',
            '4. Saha keşfi gerçekleştirilecek.',
            '5. Proje aşamaları ve iş paketleri hazırlanacak.',
            '6. Adım adım ilerleme veya ekibe devretme modelini seçeceksiniz.',
          ]
        : const [
            '1. Keşif operatörleri talebinizi görecek.',
            '2. Size uygun operatörü seçeceksiniz.',
            '3. Sabit keşif ücretini ödeyeceksiniz.',
            '4. Operatör yerinde inceleme yapacak.',
            '5. İş planınız otomatik oluşturulacak.',
            '6. Adım adım ilerleme veya ekibe devretme seçeneğini belirleyeceksiniz.',
          ];

    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: EdgeInsets.only(
              left: 20,
              right: 20,
              top: 20,
              bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
            ),
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (decision.suggestedProjectTitle != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      decision.suggestedProjectTitle!,
                      style: const TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.w600,
                        fontSize: 15,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Text(
                    lead,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      height: 1.45,
                    ),
                  ),
                  if (customerDeclinedDiscovery && reasons.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: AppTheme.accentMustard.withValues(alpha: 0.5),
                        ),
                      ),
                      child: Text(
                        'Keşif istemediğinizi belirttiniz, ancak verdiğiniz '
                        'diğer bilgiler nedeniyle saha keşfi zorunlu: '
                        '${reasons.join(', ')}',
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          height: 1.4,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  Text(
                    isProject ? 'Neden proje?' : 'Neden keşif gerekiyor?',
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ...reasons.map(
                    (r) => Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            '• ',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                          Expanded(
                            child: Text(
                              r,
                              style: const TextStyle(
                                color: AppTheme.textCream,
                                height: 1.35,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    processTitle,
                    style: const TextStyle(
                      color: AppTheme.accentMustard,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ...processSteps.map(
                    (line) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        line,
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          height: 1.35,
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ),
                  if (pricing != null) ...[
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppTheme.backgroundOlive,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        'Keşif seviyesi: ${pricing.label}\n'
                        'Sabit keşif ücreti: ${pricing.customerTotal.toStringAsFixed(0)} TL\n'
                        '(Ücret operatör seçiminden sonra ödenir.)',
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          height: 1.4,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: const Text('Keşif Talebi Oluştur'),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => Navigator.pop(ctx, false),
                    child: const Text('Bilgileri Düzenle'),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
    debugPrint(
      'DISCOVERY_PRE_CREATE_CONFIRM result=$result '
      'requestType=${decision.requestType.key} project=${decision.requiresProject}',
    );
    return result == true;
  }
}
