import 'package:cleanza/core/marketplace/customer_job_create_failure.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('open-job cap shows the server reason, not the generic rate-limit text', () {
    final message = CustomerJobCreateFailure.resolveUserMessage(
      code: 'resource-exhausted',
      message:
          'En fazla 10 aktif iş talebiniz olabilir. Mevcut işlerinizden birini '
          'tamamlayın veya iptal edin.',
      reasonCode: 'max_open_customer_jobs',
    );

    expect(message, contains('10 aktif iş talebiniz'));
    expect(message, isNot(contains('Çok fazla istek')));
  });

  test('open-job cap falls back to a clear message when the server sends none', () {
    final message = CustomerJobCreateFailure.resolveUserMessage(
      code: 'resource-exhausted',
      message: '',
      reasonCode: 'max_open_customer_jobs',
    );

    expect(message, contains('iptal edin'));
  });

  test('real rate limiting keeps the generic retry-later message', () {
    final message = CustomerJobCreateFailure.resolveUserMessage(
      code: 'resource-exhausted',
      message: 'rate limited',
      reasonCode: 'rate_limit_exceeded',
    );

    expect(message, contains('Çok fazla istek'));
  });
}
