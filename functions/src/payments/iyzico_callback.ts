import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { assertIyzicoConfigured, readIyzicoConfig } from './iyzico_config';
import { createIyzicoClient } from './iyzico_client';
import {
  applyPaidJobSideEffects,
  findPaymentByIyzicoToken,
  verifyCheckoutToken,
} from './payment_helpers';

function extractCallbackToken(req: any): string | null {
  const bodyToken = req.body?.token;
  if (typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim();
  }
  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  return null;
}

function buildRedirectHtml(success: boolean, paymentId: string): string {
  const title = success ? 'Odeme basarili' : 'Odeme basarisiz';
  const message = success
    ? 'Odemeniz alindi. Uygulamaya donebilirsiniz.'
    : 'Odeme tamamlanamadi. Uygulamaya donup tekrar deneyebilirsiniz.';

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    body { font-family: sans-serif; background: #1f2a1f; color: #f5f0df; padding: 24px; }
    .card { max-width: 420px; margin: 40px auto; background: #2c382c; border-radius: 16px; padding: 24px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
    <p style="opacity:.7;font-size:12px;">Ref: ${paymentId}</p>
  </div>
</body>
</html>`;
}

export async function verifyIyzicoCallbackHandler(req: any, res: any) {
  console.log('IYZICO_CALLBACK_RECEIVED', {
    method: req.method,
    hasBodyToken: Boolean(req.body?.token),
    hasQueryToken: Boolean(req.query?.token),
  });

  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  const token = extractCallbackToken(req);
  if (!token) {
    console.log('IYZICO_CALLBACK_FAILED reason=missing_token');
    res.status(400).send('token zorunludur');
    return;
  }

  try {
    const config = readIyzicoConfig();
    assertIyzicoConfigured(config);

    const paymentDoc = await findPaymentByIyzicoToken(token);
    if (!paymentDoc) {
      console.log('IYZICO_CALLBACK_FAILED reason=payment_not_found', { token });
      res.status(404).send('Odeme kaydi bulunamadi');
      return;
    }

    const paymentId = paymentDoc.id;
    const payment = paymentDoc.data();

    if (payment.status === 'paid') {
      res.status(200).send(buildRedirectHtml(true, paymentId));
      return;
    }

    const conversationId =
      (payment.iyzicoConversationId as string | undefined) ?? paymentId;

    const client = createIyzicoClient(config);
    const result = await verifyCheckoutToken({
      client,
      token,
      conversationId,
    });

    const paid =
      result.status === 'success' && result.paymentStatus === 'SUCCESS';
    const failed =
      result.status !== 'success' ||
      result.paymentStatus === 'FAILURE' ||
      result.paymentStatus === 'INIT_THREEDS';

    if (paid) {
      console.log('IYZICO_CALLBACK_VERIFIED', { paymentId, jobId: payment.jobId });
      await paymentDoc.ref.update({
        status: 'paid',
        iyzicoPaymentId: result.paymentId ?? null,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await applyPaidJobSideEffects({
        jobId: payment.jobId as string,
        providerId: (payment.providerId as string | undefined) ?? undefined,
        offerId: (payment.offerId as string | undefined) ?? undefined,
        purpose: (payment.purpose as string | undefined) ?? undefined,
        amount: Number(payment.amount ?? 0),
        providerAmount:
          payment.providerAmount != null
            ? Number(payment.providerAmount)
            : undefined,
      });

      console.log('PAYMENT_MARKED_PAID', {
        paymentId,
        jobId: payment.jobId,
        iyzicoPaymentId: result.paymentId ?? null,
      });

      res.status(200).send(buildRedirectHtml(true, paymentId));
      return;
    }

    if (failed) {
      await paymentDoc.ref.update({
        status: 'failed',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log('PAYMENT_MARKED_FAILED', {
        paymentId,
        jobId: payment.jobId,
        paymentStatus: result.paymentStatus ?? null,
        errorMessage: result.errorMessage ?? null,
      });
      res.status(200).send(buildRedirectHtml(false, paymentId));
      return;
    }

    console.log('IYZICO_CALLBACK_FAILED reason=unverified_status', {
      paymentId,
      paymentStatus: result.paymentStatus ?? null,
    });
    res.status(200).send(buildRedirectHtml(false, paymentId));
  } catch (error) {
    console.error('IYZICO_CALLBACK_FAILED', { error });
    res.status(500).send('Odeme dogrulanamadi');
  }
}

export const iyzicoPaymentCallback = onRequest(
  { cors: false, invoker: 'public' },
  verifyIyzicoCallbackHandler,
);
