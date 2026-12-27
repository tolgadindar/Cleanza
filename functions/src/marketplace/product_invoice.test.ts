import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as admin from 'firebase-admin';

import { canInvoiceBuyer } from '../payments/provider_finance_private';

// In-memory Firestore: just what the invoice module reads and writes.
const store = new Map<string, Record<string, unknown>>();
const writes: { path: string; data: Record<string, unknown> }[] = [];
function ref(path: string): any {
  return {
    path,
    collection: (name: string) => ({ doc: (id: string) => ref(`${path}/${name}/${id}`) }),
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data: Record<string, unknown>) => void writes.push({ path, data }),
  };
}
const fakeDb = { collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }) };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
// The buyer's identity number is read through the Admin SDK directly.
Object.defineProperty(admin, 'firestore', { value: () => fakeDb, configurable: true });

// eslint-disable-next-line @typescript-eslint/no-var-requires
const invoice = require('./product_invoice') as typeof import('./product_invoice');

const ITEMS = [{ title: 'Avize', quantity: 2, unitProductPrice: 1000, unitInstallFee: 300, unitExtraInstallFee: 50 }];
const PDF = Buffer.from('%PDF-1.7 test').toString('base64');

describe('product invoice lines', () => {
  it('adds up to the kuruş of what the buyer paid, with installation on its own line', () => {
    const lines = invoice.invoiceLines(ITEMS, 3245.01);
    assert.deepEqual(lines.map((l) => [l.title, l.quantity]), [['Avize', 2], ['Montaj hizmeti', 1]]);
    assert.equal(Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100), 324501);
    assert.ok(lines[0].amount > lines[1].amount);
  });

  it('shows nothing rather than a wrong amount', () => {
    assert.deepEqual(invoice.invoiceLines(ITEMS, 0), []);
    assert.deepEqual(invoice.invoiceLines([], 100), []);
  });
});

describe('who may sell products: only a seller who can invoice', () => {
  const company = {
    legalStatus: 'PRIVATE_COMPANY', reviewStatus: 'approved_for_invoice', registeredTitle: 'Deneme', taxOffice: 'Konak',
    taxNumber: '1234567890', iban: 'TR0', verifiedAddress: 'İzmir', email: 'a@b.test', phoneNumber: '05550000000',
  };
  it('accepts an approved company profile only', () => {
    assert.equal(canInvoiceBuyer(company), true);
    assert.equal(canInvoiceBuyer({ ...company, reviewStatus: 'pending_document_review' }), false);
    assert.equal(canInvoiceBuyer({ ...company, taxNumber: '' }), false);
    assert.equal(canInvoiceBuyer({
      legalStatus: 'PERSONAL_NON_TAXPAYER', reviewStatus: 'approved_for_expense_voucher', contactName: 'A',
      contactSurname: 'B', identityNumber: '10000000146', iban: 'TR0', verifiedAddress: 'İzmir', email: 'a@b.test',
      phoneNumber: '05550000000', expenseVoucherDeclaration: true, expenseVoucherConsent: true,
    }), false);
    assert.equal(canInvoiceBuyer({}), false);
  });

  it('is checked by the server on listing, publishing and ordering', () => {
    const src = (f: string) => readFileSync(join(__dirname, '../../src/marketplace', f), 'utf8');
    const catalog = src('product_catalog.ts');
    const body = (from: string, to: string) =>
      catalog.slice(catalog.indexOf(from), to ? catalog.indexOf(to) : undefined);
    assert.match(body('export const upsertProductListing', 'export const setProductListingAvailability'), /assertSellerCanInvoice/);
    assert.match(body('export const setProductListingAvailability', 'export const setProviderInstallZones'), /assertSellerCanInvoice/);
    assert.match(body('export const reviewProductListing', ''), /assertSellerCanInvoice/);
    assert.match(src('product_orders.ts'), /!canInvoiceBuyer\(sellerFinance\)/);
    assert.match(src('product_sales_page.ts'), /canInvoiceBuyer\(finance\)/);
  });
});

describe('product invoice: access and upload', () => {
  const saved: string[] = [];
  const mails: { toEmail: string; attachments?: unknown[] }[] = [];
  const deps = {
    saveFile: async (path: string) => void saved.push(path),
    sendEmail: async (m: { toEmail: string; attachments?: unknown[] }) => {
      mails.push(m);
      return { status: 'sent' as const };
    },
  };
  const job = (over: Record<string, unknown> = {}) => ({
    jobKind: 'product_install', acceptedProviderId: 'usta', customerId: 'alici', title: 'Avize',
    isTestData: false, productOrder: { stage: 'completed', invoice: { path: 'x' } }, ...over,
  });
  beforeEach(() => {
    store.clear();
    writes.length = 0;
    saved.length = 0;
    mails.length = 0;
    store.set('jobs/is1', job());
    store.set('users/alici', { email: 'alici@usta-yerel-test.org' });
  });

  it('refuses anyone but the seller, and any order that is not completed', async () => {
    await assert.rejects(invoice.productInvoiceInfo('baska', 'is1'), /yetkiniz yok/);
    await assert.rejects(invoice.productInvoiceInfo(undefined, 'is1'), /Giriş gerekli/);
    store.set('jobs/is1', job({ productOrder: { stage: 'accepted' } }));
    await assert.rejects(invoice.productInvoiceInfo('usta', 'is1'), /tamamlanınca/);
    await assert.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: PDF }, deps), /tamamlanınca/);
    assert.equal(saved.length, 0);
  });

  it('tells the seller when the buyer gave no identity number, instead of an empty field', async () => {
    store.set('users/alici', { fullName: 'Deneme Alıcı' });
    const undeclared = await invoice.productInvoiceInfo('usta', 'is1');
    assert.equal(undeclared.identityNumber, 'TCKN bildirilmedi (nihai tüketici, 11111111111)');
    assert.equal(undeclared.identityDeclared, false);

    store.set('customerPaymentPrivate/alici', { identityNumber: '10000000146' });
    const declared = await invoice.productInvoiceInfo('usta', 'is1');
    assert.equal(declared.identityNumber, '10000000146');
    assert.equal(declared.identityDeclared, true);
  });

  it('accepts only a PDF of at most 5 MB', async () => {
    const png = Buffer.from('\u0089PNG....').toString('base64');
    await assert.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: png }, deps), /PDF/);
    const big = Buffer.alloc(5 * 1024 * 1024 + 10).toString('base64');
    await assert.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: big }, deps), /5 MB/);
    assert.equal(saved.length, 0);
  });

  it('stores it under the order, records it and e-mails it to the buyer', async () => {
    const result = await invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: PDF }, deps);
    assert.deepEqual(result, { ok: true, emailed: true });
    assert.match(saved[0], /^productOrders\/is1\/usta\/fatura_\d+\.pdf$/);
    assert.equal(writes[0].path, 'jobs/is1');
    assert.equal(mails[0].toEmail, 'alici@usta-yerel-test.org');
    assert.equal(mails[0].attachments?.length, 1);
  });
});
