import * as admin from 'firebase-admin';
import {
  DEFAULT_FINANCE_CONFIG,
  normalizeFinanceConfig,
  type FinanceConfig,
} from './cleanza_pricing';

export async function readFinanceConfig(): Promise<FinanceConfig> {
  const doc = await admin.firestore().collection('system_settings').doc('finance').get();
  if (!doc.exists) {
    return { ...DEFAULT_FINANCE_CONFIG };
  }
  return normalizeFinanceConfig(doc.data() as Record<string, unknown>);
}
