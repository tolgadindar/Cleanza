"use strict";
/**
 * Institution jobs ("Kurum İşleri", first customer TCDD), owner decision
 * 28 Dec 2026: Cleanza bids in its own name, a known usta does the work, the
 * institution pays Cleanza's IBAN after the work, and the usta is paid the
 * same day. Pure rules only; nothing here moves money.
 *
 * Kept apart from `jobs` on purpose: these jobs are never listed to ustas and
 * never touch iyzico. All amounts are integer kuruş.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstitutionJobError = exports.USTA_PAYMENT_LIMIT_DAYS = exports.TAX_CLEARANCE_DAYS = exports.VAT_PERCENT = exports.USTA_BASES = exports.DOCUMENT_KINDS = exports.INSTITUTION_CLOSED = exports.INSTITUTION_STAGES = void 0;
exports.istanbulDay = istanbulDay;
exports.addDays = addDays;
exports.institutionAmounts = institutionAmounts;
exports.bidInput = bidInput;
exports.hasDocument = hasDocument;
exports.newInstitutionJob = newInstitutionJob;
exports.completeStage = completeStage;
exports.previousStage = previousStage;
exports.documentAllowed = documentAllowed;
exports.institutionAlerts = institutionAlerts;
/** The step a job is waiting for, in order. */
exports.INSTITUTION_STAGES = [
    'usta_price',
    'bid',
    'contract',
    'work',
    'invoice',
    'money',
    'payout',
    'paid',
];
/** Ends without a payout. */
exports.INSTITUTION_CLOSED = ['lost', 'cancelled'];
exports.DOCUMENT_KINDS = [
    'contract',
    'subcontractor_approval',
    'acceptance',
    'our_invoice',
    'usta_invoice',
    'incoming_receipt',
    'payout_receipt',
];
/**
 * How the usta is allowed on the institution's site. An usta on our own payroll
 * is paid by wage slip, not by invoice, so that case is not handled here.
 */
exports.USTA_BASES = ['institution_approved', 'contract_allows'];
exports.VAT_PERCENT = 20;
/** "Vergi borcu yoktur" is valid for 15 days from its date. */
exports.TAX_CLEARANCE_DAYS = 15;
/** TTK 1530: longest payment term towards a small business. */
exports.USTA_PAYMENT_LIMIT_DAYS = 60;
class InstitutionJobError extends Error {
}
exports.InstitutionJobError = InstitutionJobError;
const fail = (message) => {
    throw new InstitutionJobError(message);
};
function text(value) {
    return String(value ?? '').trim();
}
function requiredText(value, message, max = 200) {
    const result = text(value);
    if (!result || result.length > max)
        fail(message);
    return result;
}
function minor(value, message, min = 1) {
    const amount = Number(value);
    if (value == null || !Number.isSafeInteger(amount) || amount < min || amount > 10000000000)
        fail(message);
    return amount;
}
/** Never assumed to be zero: a forgotten rate would make every total wrong. */
function tenths(value) {
    if (value == null)
        fail('KDV tevkifat oranlarını seçin (yoksa "Yok").');
    const rate = Number(value);
    if (!Number.isInteger(rate) || rate < 0 || rate > 10)
        fail('KDV tevkifatı 0 ile 10 arasında olmalı.');
    return rate;
}
const DAY_MS = 24 * 60 * 60 * 1000;
/** "2026-12-28" for the Istanbul calendar day of an instant. */
function istanbulDay(ms) {
    return new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function addDays(day, days) {
    return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
function isDay(value) {
    if (!/^20\d\d-\d\d-\d\d$/.test(value))
        return false;
    const ms = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
function day(value, message) {
    const result = text(value);
    if (!isDay(result))
        fail(message);
    return result;
}
/** A day on which something already happened. */
function pastDay(value, message, today) {
    const result = day(value, message);
    if (result > today)
        fail('İleri bir tarih seçilemez.');
    return result;
}
/** cashLeft + vatCredit is always exactly Cleanza's share. */
function institutionAmounts(input) {
    const vat = (net) => Math.round((net * exports.VAT_PERCENT) / 100);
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
function bidInput(job, data) {
    return {
        ustaNetMinor: Number(job.ustaNetMinor),
        shareMinor: minor(data.shareMinor, 'Cleanza payını yazın.', 0),
        extraCostMinor: minor(data.extraCostMinor ?? 0, 'Masraf tutarı geçersiz.', 0),
        customerWithholdingTenths: tenths(data.customerWithholdingTenths),
        ustaWithholdingTenths: tenths(data.ustaWithholdingTenths),
    };
}
function hasDocument(job, kind) {
    return !!(job.documents ?? {})[kind];
}
function requireDocument(job, kind, message) {
    if (!hasDocument(job, kind))
        fail(message);
}
function newInstitutionJob(data) {
    return {
        institutionName: requiredText(data.institutionName, 'Kurum adını yazın.', 120),
        title: requiredText(data.title, 'Yapılacak işi yazın.', 160),
        providerId: requiredText(data.providerId, 'Ustayı seçin.', 128),
        stage: 'usta_price',
    };
}
/**
 * Checks one step and returns the fields it stores, `stage` included.
 * Everything the next step relies on is required here, so no later step can be
 * reached with a gap behind it.
 */
function completeStage(job, data, today) {
    switch (job.stage) {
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
            if (!exports.USTA_BASES.includes(ustaBasis)) {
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
            if (expectedPaymentDate < ourInvoiceDate)
                fail('Beklenen ödeme günü fatura tarihinden önce olamaz.');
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
            const expected = Number(job.amounts.expectedIncomingMinor);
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
            if (paidDate < text(job.receivedDate))
                fail('Ustaya ödeme, para gelmeden önce olamaz.');
            return { paidDate, stage: 'paid' };
        }
        default:
            return fail('Bu iş kapanmış.');
    }
}
/** The step before, for a wrong entry. A paid or closed job stays as it is. */
function previousStage(stage) {
    const at = exports.INSTITUTION_STAGES.indexOf(stage);
    if (at <= 0 || stage === 'paid')
        return fail('Bu aşama geri alınamaz.');
    return exports.INSTITUTION_STAGES[at - 1];
}
/** Which documents may be added or replaced while a job waits at [stage]. */
function documentAllowed(stage, kind) {
    const at = {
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
/** What the team must be told today about one job. */
function institutionAlerts(job, today) {
    const alerts = [];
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
        const limit = isDay(invoiced) ? addDays(invoiced, exports.USTA_PAYMENT_LIMIT_DAYS) : '';
        if (limit && addDays(today, 7) >= limit) {
            alerts.push({
                key: 'usta_limit',
                title: 'Ustaya ödeme süresi doluyor',
                body: `${name}: ustanın faturasının üzerinden geçen süre ${exports.USTA_PAYMENT_LIMIT_DAYS} güne yaklaştı ya da geçti.`,
            });
        }
        const clearance = text(job.taxClearanceDate);
        const ends = isDay(clearance) ? addDays(clearance, exports.TAX_CLEARANCE_DAYS) : '';
        if (ends && addDays(today, 3) >= ends) {
            alerts.push({ key: 'tax_clearance', title: 'Vergi borcu yoktur yazısı yenilenmeli', body: `${name}: yazının süresi doluyor ya da doldu.` });
        }
    }
    return alerts;
}
