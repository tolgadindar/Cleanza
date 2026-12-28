/**
 * Institution jobs ("Kurum İşleri", first customer TCDD), owner decision
 * 28 Dec 2026: Cleanza bids in its own name, a known usta does the work, the
 * institution pays Cleanza's IBAN after the work, and the usta is paid the
 * same day. Pure rules only; nothing here moves money.
 *
 * Kept apart from `jobs` on purpose: these jobs are never listed to ustas and
 * never touch iyzico. All amounts are integer kuruş.
 */

type Json = Record<string, unknown>;

/** The step a job is waiting for, in order. */
export const INSTITUTION_STAGES = [
  'usta_price',
  'bid',
  'contract',
  'work',
  'invoice',
  'money',
  'payout',
  'paid',
] as const;
export type InstitutionStage = (typeof INSTITUTION_STAGES)[number];
/** Ends without a payout. */
export const INSTITUTION_CLOSED = ['lost', 'cancelled'] as const;

export const DOCUMENT_KINDS = [
  'contract',
  'subcontractor_approval',
  'acceptance',
  'our_invoice',
  'usta_invoice',
  'incoming_receipt',
  'payout_receipt',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/**
 * How the usta is allowed on the institution's site. An usta on our own payroll
 * is paid by wage slip, not by invoice, so that case is not handled here.
 */
export const USTA_BASES = ['institution_approved', 'contract_allows'] as const;

export const VAT_PERCENT = 20;
/** "Vergi borcu yoktur" is valid for 15 days from its date. */
export const TAX_CLEARANCE_DAYS = 15;
/** TTK 1530: longest payment term towards a small business. */
export const USTA_PAYMENT_LIMIT_DAYS = 60;

export class InstitutionJobError extends Error {}
const fail = (message: string): never => {
  throw new InstitutionJobError(message);
};

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function requiredText(value: unknown, message: string, max = 200): string {
  const result = text(value);
  if (!result || result.length > max) fail(message);
  return result;
}

function minor(value: unknown, message: string, min = 1): number {
  const amount = Number(value);
  if (value == null || !Number.isSafeInteger(amount) || amount < min || amount > 100_000_000_00) fail(message);
  return amount;
}

/** Never assumed to be zero: a forgotten rate would make every total wrong. */
function tenths(value: unknown): number {
  if (value == null) fail('KDV tevkifat oranlarını seçin (yoksa "Yok").');
  const rate = Number(value);
  if (!Number.isInteger(rate) || rate < 0 || rate > 10) fail('KDV tevkifatı 0 ile 10 arasında olmalı.');
  return rate;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "2026-12-28" for the Istanbul calendar day of an instant. */
export function istanbulDay(ms: number): string {
  return new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function isDay(value: string): boolean {
  if (!/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function day(value: unknown, message: string): string {
  const result = text(value);
  if (!isDay(result)) fail(message);
  return result;
}

/** A day on which something already happened. */
function pastDay(value: unknown, message: string, today: string): string {
  const result = day(value, message);
  if (result > today) fail('İleri bir tarih seçilemez.');
  return result;
}

export type InstitutionAmounts = {
  bidNetMinor: number;
  bidVatMinor: number;
  bidTotalMinor: number;
  /** VAT the institution pays to the state instead of to Cleanza. */
  customerWithheldMinor: number;
  expectedIncomingMinor: number;
  ustaVatMinor: number;
  /** VAT Cleanza pays to the state instead of to the usta. */
  ustaWithheldMinor: number;
  ustaPayableMinor: number;
  /** Cash left after the usta, the withheld usta VAT and the extra costs. */
  cashLeftMinor: number;
  /** Positive: VAT waiting as a credit. Negative: VAT still to be paid. */
  vatCreditMinor: number;
};

/** cashLeft + vatCredit is always exactly Cleanza's share. */
export function institutionAmounts(input: {
  ustaNetMinor: number;
  shareMinor: number;
  extraCostMinor: number;
  customerWithholdingTenths: number;
  ustaWithholdingTenths: number;
}): InstitutionAmounts {
  const vat = (net: number) => Math.round((net * VAT_PERCENT) / 100);
  const bidNetMinor = input.ustaNetMinor + input.shareMinor + input.extraCostMinor;
  const bidVatMinor = vat(bidNetMinor);
  const customerWithheldMinor = Math.round((bidVatMinor * input.customerWithholdingTenths) / 10);
  const expectedIncomingMinor = bidNetMinor + bidVatMinor - customerWithheldMinor;
  const ustaVatMinor = vat(input.ustaNetMinor);
  const ustaWithheldMinor = Math.round((ustaVatMinor * input.ustaWithholdingTenths) / 10);
  const ustaPayableMinor = input.ustaNetMinor + ustaVatMinor - ustaWithheldMinor;
  return {
    bidNetMinor,
    bidVatMinor,
    bidTotalMinor: bidNetMinor + bidVatMinor,
    customerWithheldMinor,
    expectedIncomingMinor,
    ustaVatMinor,
    ustaWithheldMinor,
    ustaPayableMinor,
    cashLeftMinor: expectedIncomingMinor - ustaPayableMinor - ustaWithheldMinor - input.extraCostMinor,
    vatCreditMinor: ustaVatMinor - (bidVatMinor - customerWithheldMinor),
  };
}

/** The bid form's numbers, checked; also behind the form's "Hesapla". */
export function bidInput(job: Json, data: Json) {
  return {
    ustaNetMinor: Number(job.ustaNetMinor),
    shareMinor: minor(data.shareMinor, 'Cleanza payını yazın.', 0),
    extraCostMinor: minor(data.extraCostMinor ?? 0, 'Masraf tutarı geçersiz.', 0),
    customerWithholdingTenths: tenths(data.customerWithholdingTenths),
    ustaWithholdingTenths: tenths(data.ustaWithholdingTenths),
  };
}

export function hasDocument(job: Json, kind: DocumentKind): boolean {
  return !!((job.documents ?? {}) as Json)[kind];
}

function requireDocument(job: Json, kind: DocumentKind, message: string): void {
  if (!hasDocument(job, kind)) fail(message);
}

export function newInstitutionJob(data: Json): Json {
  return {
    institutionName: requiredText(data.institutionName, 'Kurum adını yazın.', 120),
    title: requiredText(data.title, 'Yapılacak işi yazın.', 160),
    providerId: requiredText(data.providerId, 'Ustayı seçin.', 128),
    stage: 'usta_price' satisfies InstitutionStage,
  };
}

/**
 * Checks one step and returns the fields it stores, `stage` included.
 * Everything the next step relies on is required here, so no later step can be
 * reached with a gap behind it.
 */
export function completeStage(job: Json, data: Json, today: string): Json {
  switch (job.stage as InstitutionStage) {
    case 'usta_price':
      return { ustaNetMinor: minor(data.ustaNetMinor, 'Ustanın KDV hariç fiyatını yazın.'), stage: 'bid' };

    case 'bid': {
      const input = bidInput(job, data);
      return {
        ...input,
        bidDate: pastDay(data.bidDate, 'Teklif tarihini seçin.', today),
        amounts: institutionAmounts(input),
        stage: 'contract',
      };
    }

    case 'contract': {
      requireDocument(job, 'contract', 'Sözleşmeyi ya da sipariş yazısını yükleyin.');
      const ustaBasis = text(data.ustaBasis);
      if (!(USTA_BASES as readonly string[]).includes(ustaBasis)) {
        fail('Ustanın kurumda hangi izinle çalışacağını seçin.');
      }
      if (ustaBasis === 'institution_approved') {
        requireDocument(job, 'subcontractor_approval', 'Kurumun alt yüklenici onayını yükleyin.');
      }
      return { ustaBasis, contractDate: pastDay(data.contractDate, 'Sözleşme tarihini seçin.', today), stage: 'work' };
    }

    case 'work':
      requireDocument(job, 'acceptance', 'Kurumun kabul belgesini yükleyin.');
      return { acceptanceDate: pastDay(data.acceptanceDate, 'Kabul tarihini seçin.', today), stage: 'invoice' };

    case 'invoice': {
      requireDocument(job, 'our_invoice', 'Kuruma kestiğimiz faturayı yükleyin.');
      requireDocument(job, 'usta_invoice', 'Ustanın bize kestiği faturayı yükleyin.');
      const ourInvoiceDate = pastDay(data.ourInvoiceDate, 'Fatura tarihimizi seçin.', today);
      const expectedPaymentDate = day(data.expectedPaymentDate, 'Beklenen ödeme gününü seçin.');
      if (expectedPaymentDate < ourInvoiceDate) fail('Beklenen ödeme günü fatura tarihinden önce olamaz.');
      return {
        ourInvoiceNo: requiredText(data.ourInvoiceNo, 'Fatura numaramızı yazın.', 40),
        ourInvoiceDate,
        ustaInvoiceNo: requiredText(data.ustaInvoiceNo, 'Ustanın fatura numarasını yazın.', 40),
        ustaInvoiceDate: pastDay(data.ustaInvoiceDate, 'Ustanın fatura tarihini seçin.', today),
        expectedPaymentDate,
        stage: 'money',
      };
    }

    case 'money': {
      requireDocument(job, 'incoming_receipt', 'Gelen paranın dekontunu yükleyin.');
      const receivedMinor = minor(data.receivedMinor, 'Hesaba gelen tutarı yazın.');
      const expected = Number((job.amounts as InstitutionAmounts).expectedIncomingMinor);
      const differenceNote = text(data.differenceNote).slice(0, 300);
      if (receivedMinor !== expected && !differenceNote) {
        fail('Gelen tutar beklenenden farklı. Farkın nedenini yazın.');
      }
      return {
        receivedMinor,
        receivedDate: pastDay(data.receivedDate, 'Paranın geldiği günü seçin.', today),
        differenceNote,
        stage: 'payout',
      };
    }

    case 'payout': {
      requireDocument(job, 'payout_receipt', 'Ustaya yapılan havalenin dekontunu yükleyin.');
      const paidDate = pastDay(data.paidDate, 'Ödeme gününü seçin.', today);
      if (paidDate < text(job.receivedDate)) fail('Ustaya ödeme, para gelmeden önce olamaz.');
      return { paidDate, stage: 'paid' };
    }

    default:
      return fail('Bu iş kapanmış.');
  }
}

/** The step before, for a wrong entry. A paid or closed job stays as it is. */
export function previousStage(stage: string): InstitutionStage {
  const at = (INSTITUTION_STAGES as readonly string[]).indexOf(stage);
  if (at <= 0 || stage === 'paid') return fail('Bu aşama geri alınamaz.');
  return INSTITUTION_STAGES[at - 1];
}

/** Which documents may be added or replaced while a job waits at [stage]. */
export function documentAllowed(stage: string, kind: DocumentKind): boolean {
  const at: Record<DocumentKind, InstitutionStage> = {
    contract: 'contract',
    subcontractor_approval: 'contract',
    acceptance: 'work',
    our_invoice: 'invoice',
    usta_invoice: 'invoice',
    incoming_receipt: 'money',
    payout_receipt: 'payout',
  };
  return at[kind] === stage;
}

export type InstitutionAlert = { key: string; title: string; body: string };

/** What the team must be told today about one job. */
export function institutionAlerts(job: Json, today: string): InstitutionAlert[] {
  const alerts: InstitutionAlert[] = [];
  const name = `${text(job.institutionName)}, ${text(job.title)}`;
  if (job.stage === 'payout') {
    alerts.push({ key: 'usta_unpaid', title: 'Kurum parası geldi, usta ödenmedi', body: `${name}: ustanın ödemesini bugün gönderin.` });
  }
  if (job.stage === 'money') {
    const expected = text(job.expectedPaymentDate);
    if (expected && expected < today) {
      alerts.push({ key: 'money_late', title: 'Kurum ödemesi gecikti', body: `${name}: beklenen gün geçti, kurumu arayın.` });
    }
    const invoiced = text(job.ustaInvoiceDate);
    const limit = isDay(invoiced) ? addDays(invoiced, USTA_PAYMENT_LIMIT_DAYS) : '';
    if (limit && addDays(today, 7) >= limit) {
      alerts.push({
        key: 'usta_limit',
        title: 'Ustaya ödeme süresi doluyor',
        body: `${name}: ustanın faturasının üzerinden geçen süre ${USTA_PAYMENT_LIMIT_DAYS} güne yaklaştı ya da geçti.`,
      });
    }
    const clearance = text(job.taxClearanceDate);
    const ends = isDay(clearance) ? addDays(clearance, TAX_CLEARANCE_DAYS) : '';
    if (ends && addDays(today, 3) >= ends) {
      alerts.push({ key: 'tax_clearance', title: 'Vergi borcu yoktur yazısı yenilenmeli', body: `${name}: yazının süresi doluyor ya da doldu.` });
    }
  }
  return alerts;
}
