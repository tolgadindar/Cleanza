/**
 * Admin review for provider regulated-work capabilities (usta belge sistemi,
 * operatör onayı 2026-08-03). Companion to
 * functions/src/marketplace/regulated_work_gate.ts, which reads the
 * providerCapabilities collection this file writes to. The provider-facing
 * submitProviderCapabilityRequest callable can only ever create a 'pending'
 * record — approval/rejection is exclusively done here, gated by the
 * existing 'providers.approve' staff permission (see DO_NOT_DUPLICATE.md —
 * CRM authorization canonical owner is staff_permissions.ts).
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore, adminFieldValue } from '../test_accounts/admin_sdk';
import { loadStaffContext, assertStaffPermission, writeStaffAudit } from './staff_permissions';

const db = () => adminFirestore();

const VALID_STATUSES = new Set(['approved', 'rejected', 'pending']);

export const setProviderCapabilityStatus = onCall(
  { region: 'us-central1' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'providers.approve');

    const providerId = String(request.data?.providerId ?? '').trim();
    const categoryId = String(request.data?.categoryId ?? '').trim();
    const subcategoryId = String(request.data?.subcategoryId ?? '').trim();
    const status = String(request.data?.status ?? '').trim();
    const expiryDateRaw = request.data?.expiryDate;
    const notes = String(request.data?.notes ?? '').trim();

    if (!providerId) throw new HttpsError('invalid-argument', 'providerId gerekli.');
    if (!categoryId) throw new HttpsError('invalid-argument', 'categoryId gerekli.');
    if (!VALID_STATUSES.has(status)) {
      throw new HttpsError('invalid-argument', "status 'approved', 'rejected' veya 'pending' olmalı.");
    }

    const capId = subcategoryId
      ? `${providerId}_${categoryId}_${subcategoryId}`
      : `${providerId}_${categoryId}`;
    const ref = db().collection('providerCapabilities').doc(capId);
    const existing = await ref.get();
    if (!existing.exists) {
      throw new HttpsError('not-found', 'Usta bu kategori için henüz belge göndermemiş.');
    }

    let expiryDate: Date | null = null;
    if (expiryDateRaw) {
      const parsed = new Date(String(expiryDateRaw));
      if (!Number.isNaN(parsed.getTime())) expiryDate = parsed;
    }

    const FieldValue = adminFieldValue();
    await ref.set(
      {
        status,
        expiryDate: expiryDate ?? null,
        reviewNotes: notes || null,
        reviewedBy: ctx.uid,
        reviewedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    await writeStaffAudit({
      eventType: 'provider_capability_status_changed',
      actorUid: ctx.uid,
      providerId,
      categoryId,
      subcategoryId: subcategoryId || null,
      status,
      isTestData: existing.data()?.isTestData === true,
    });

    return { ok: true };
  },
);

const VALID_GATE_MODES = new Set(['grandfather', 'strict']);

/**
 * Toggles the regulated-work eligibility gate's rollout mode (usta belge
 * sistemi, operatör talebi 2026-08-03 — "otomatik grandfather dönemimiz
 * olsun ... sonrasında daha da sıkı olacak"). Launch default (no doc, or
 * this callable never invoked) is 'grandfather' — see
 * regulated_work_gate.ts's regulatedWorkGateMode().
 */
export const setRegulatedWorkGateMode = onCall(
  { region: 'us-central1' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'providers.approve');

    const mode = String(request.data?.mode ?? '').trim();
    if (!VALID_GATE_MODES.has(mode)) {
      throw new HttpsError('invalid-argument', "mode 'grandfather' veya 'strict' olmalı.");
    }

    const FieldValue = adminFieldValue();
    await db().collection('system_settings').doc('regulatedWorkGate').set(
      {
        mode,
        updatedBy: ctx.uid,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    await writeStaffAudit({
      eventType: 'regulated_work_gate_mode_changed',
      actorUid: ctx.uid,
      mode,
    });

    return { ok: true, mode };
  },
);

/** CRM list view: pending-first, then everything else, newest first. */
export const listProviderCapabilityRequests = onCall(
  { region: 'us-central1' },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'providers.approve');

    const statusFilter = String(request.data?.status ?? '').trim();
    let query = db().collection('providerCapabilities') as FirebaseFirestore.Query;
    if (VALID_STATUSES.has(statusFilter)) {
      query = query.where('status', '==', statusFilter);
    }
    const snap = await query.limit(200).get();

    const items = snap.docs.map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      return {
        id: doc.id,
        providerId: String(data.providerId ?? ''),
        categoryId: String(data.categoryId ?? ''),
        subcategoryId: data.subcategoryId ? String(data.subcategoryId) : null,
        subcategoryLabel: data.subcategoryLabel ? String(data.subcategoryLabel) : null,
        status: String(data.status ?? 'pending'),
        requiredDocuments: Array.isArray(data.requiredDocuments)
          ? data.requiredDocuments.map(String)
          : [],
        submittedAt: data.submittedAt ?? null,
        reviewedAt: data.reviewedAt ?? null,
        reviewedBy: data.reviewedBy ?? null,
        reviewNotes: data.reviewNotes ?? null,
        isTestData: data.isTestData === true,
      };
    });

    items.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return 0;
    });

    const gateModeSnap = await db().collection('system_settings').doc('regulatedWorkGate').get();
    const gateMode = gateModeSnap.data()?.mode === 'strict' ? 'strict' : 'grandfather';

    return { ok: true, items, gateMode };
  },
);
