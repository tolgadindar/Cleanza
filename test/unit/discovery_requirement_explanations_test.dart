import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/discovery_flow_constants.dart';
import 'package:cleanza/core/marketplace/discovery_requirement_service.dart';

/// Regresyon koruması: dört farklı keşif sebep kodu (kırma/söküm, moloz,
/// ölçüm, alan eşiği) önceden tek bir jenerik cümlede birleşiyordu
/// ("Kırma/söküm ve ölçüm gerekiyor."). Artık her kod kendi net cümlesini
/// üretmeli, böylece müşteri gerçekte hangi sebebin tetiklendiğini görebilir.
void main() {
  test(
    'demolition, debris_removal, measurement_required ve '
    'area_above_threshold birbirinden farklı cümleler üretir',
    () {
      final demolition = DiscoveryRequirementService.customerExplanationsFor([
        DiscoveryFlowConstants.reasonDemolition,
      ]);
      final debris = DiscoveryRequirementService.customerExplanationsFor([
        'debris_removal',
      ]);
      final measurement = DiscoveryRequirementService.customerExplanationsFor([
        DiscoveryFlowConstants.reasonMeasurementRequired,
      ]);
      final areaThreshold = DiscoveryRequirementService.customerExplanationsFor(
        ['area_above_threshold'],
      );

      expect(demolition, ['Kırma/söküm işi gerekiyor.']);
      expect(debris, ['Moloz çıkışı ve tahliyesi gerekiyor.']);
      expect(measurement, ['Yerinde ölçüm gerekiyor.']);
      expect(
        areaThreshold,
        ['Alan büyüklüğü nedeniyle yerinde değerlendirme gerekiyor.'],
      );

      final all = <String>{
        ...demolition,
        ...debris,
        ...measurement,
        ...areaThreshold,
      };
      expect(all.length, 4, reason: 'dört kod dört farklı cümle üretmeli');
    },
  );

  test(
    'birden fazla tetiklenen sebep, tekrar etmeyen ayrı cümleler listesi '
    'döner',
    () {
      final explanations = DiscoveryRequirementService.customerExplanationsFor([
        DiscoveryFlowConstants.reasonDemolition,
        'debris_removal',
      ]);
      expect(explanations, [
        'Kırma/söküm işi gerekiyor.',
        'Moloz çıkışı ve tahliyesi gerekiyor.',
      ]);
    },
  );
}
