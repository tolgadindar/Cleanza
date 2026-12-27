"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const admin = __importStar(require("firebase-admin"));
const provider_finance_private_1 = require("../payments/provider_finance_private");
// In-memory Firestore: just what the invoice module reads and writes.
const store = new Map();
const writes = [];
function ref(path) {
    return {
        path,
        collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
        set: async (data) => void writes.push({ path, data }),
    };
}
const fakeDb = { collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }) };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
// The buyer's identity number is read through the Admin SDK directly.
Object.defineProperty(admin, 'firestore', { value: () => fakeDb, configurable: true });
// eslint-disable-next-line @typescript-eslint/no-var-requires
const invoice = require('./product_invoice');
const ITEMS = [{ title: 'Avize', quantity: 2, unitProductPrice: 1000, unitInstallFee: 300, unitExtraInstallFee: 50 }];
const PDF = Buffer.from('%PDF-1.7 test').toString('base64');
(0, node_test_1.describe)('product invoice lines', () => {
    (0, node_test_1.it)('adds up to the kuruş of what the buyer paid, with installation on its own line', () => {
        const lines = invoice.invoiceLines(ITEMS, 3245.01);
        node_assert_1.strict.deepEqual(lines.map((l) => [l.title, l.quantity]), [['Avize', 2], ['Montaj hizmeti', 1]]);
        node_assert_1.strict.equal(Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100), 324501);
        node_assert_1.strict.ok(lines[0].amount > lines[1].amount);
    });
    (0, node_test_1.it)('shows nothing rather than a wrong amount', () => {
        node_assert_1.strict.deepEqual(invoice.invoiceLines(ITEMS, 0), []);
        node_assert_1.strict.deepEqual(invoice.invoiceLines([], 100), []);
    });
});
(0, node_test_1.describe)('who may sell products: only a seller who can invoice', () => {
    const company = {
        legalStatus: 'PRIVATE_COMPANY', reviewStatus: 'approved_for_invoice', registeredTitle: 'Deneme', taxOffice: 'Konak',
        taxNumber: '1234567890', iban: 'TR0', verifiedAddress: 'İzmir', email: 'a@b.test', phoneNumber: '05550000000',
    };
    (0, node_test_1.it)('accepts an approved company profile only', () => {
        node_assert_1.strict.equal((0, provider_finance_private_1.canInvoiceBuyer)(company), true);
        node_assert_1.strict.equal((0, provider_finance_private_1.canInvoiceBuyer)({ ...company, reviewStatus: 'pending_document_review' }), false);
        node_assert_1.strict.equal((0, provider_finance_private_1.canInvoiceBuyer)({ ...company, taxNumber: '' }), false);
        node_assert_1.strict.equal((0, provider_finance_private_1.canInvoiceBuyer)({
            legalStatus: 'PERSONAL_NON_TAXPAYER', reviewStatus: 'approved_for_expense_voucher', contactName: 'A',
            contactSurname: 'B', identityNumber: '10000000146', iban: 'TR0', verifiedAddress: 'İzmir', email: 'a@b.test',
            phoneNumber: '05550000000', expenseVoucherDeclaration: true, expenseVoucherConsent: true,
        }), false);
        node_assert_1.strict.equal((0, provider_finance_private_1.canInvoiceBuyer)({}), false);
    });
    (0, node_test_1.it)('is checked by the server on listing, publishing and ordering', () => {
        const src = (f) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../src/marketplace', f), 'utf8');
        const catalog = src('product_catalog.ts');
        const body = (from, to) => catalog.slice(catalog.indexOf(from), to ? catalog.indexOf(to) : undefined);
        node_assert_1.strict.match(body('export const upsertProductListing', 'export const setProductListingAvailability'), /assertSellerCanInvoice/);
        node_assert_1.strict.match(body('export const setProductListingAvailability', 'export const setProviderInstallZones'), /assertSellerCanInvoice/);
        node_assert_1.strict.match(body('export const reviewProductListing', ''), /assertSellerCanInvoice/);
        node_assert_1.strict.match(src('product_orders.ts'), /!canInvoiceBuyer\(sellerFinance\)/);
        node_assert_1.strict.match(src('product_sales_page.ts'), /canInvoiceBuyer\(finance\)/);
    });
});
(0, node_test_1.describe)('product invoice: access and upload', () => {
    const saved = [];
    const mails = [];
    const deps = {
        saveFile: async (path) => void saved.push(path),
        sendEmail: async (m) => {
            mails.push(m);
            return { status: 'sent' };
        },
    };
    const job = (over = {}) => ({
        jobKind: 'product_install', acceptedProviderId: 'usta', customerId: 'alici', title: 'Avize',
        isTestData: false, productOrder: { stage: 'completed', invoice: { path: 'x' } }, ...over,
    });
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        writes.length = 0;
        saved.length = 0;
        mails.length = 0;
        store.set('jobs/is1', job());
        store.set('users/alici', { email: 'alici@usta-yerel-test.org' });
    });
    (0, node_test_1.it)('refuses anyone but the seller, and any order that is not completed', async () => {
        await node_assert_1.strict.rejects(invoice.productInvoiceInfo('baska', 'is1'), /yetkiniz yok/);
        await node_assert_1.strict.rejects(invoice.productInvoiceInfo(undefined, 'is1'), /Giriş gerekli/);
        store.set('jobs/is1', job({ productOrder: { stage: 'accepted' } }));
        await node_assert_1.strict.rejects(invoice.productInvoiceInfo('usta', 'is1'), /tamamlanınca/);
        await node_assert_1.strict.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: PDF }, deps), /tamamlanınca/);
        node_assert_1.strict.equal(saved.length, 0);
    });
    (0, node_test_1.it)('tells the seller when the buyer gave no identity number, instead of an empty field', async () => {
        store.set('users/alici', { fullName: 'Deneme Alıcı' });
        const undeclared = await invoice.productInvoiceInfo('usta', 'is1');
        node_assert_1.strict.equal(undeclared.identityNumber, 'TCKN bildirilmedi (nihai tüketici, 11111111111)');
        node_assert_1.strict.equal(undeclared.identityDeclared, false);
        store.set('customerPaymentPrivate/alici', { identityNumber: '10000000146' });
        const declared = await invoice.productInvoiceInfo('usta', 'is1');
        node_assert_1.strict.equal(declared.identityNumber, '10000000146');
        node_assert_1.strict.equal(declared.identityDeclared, true);
    });
    (0, node_test_1.it)('accepts only a PDF of at most 5 MB', async () => {
        const png = Buffer.from('\u0089PNG....').toString('base64');
        await node_assert_1.strict.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: png }, deps), /PDF/);
        const big = Buffer.alloc(5 * 1024 * 1024 + 10).toString('base64');
        await node_assert_1.strict.rejects(invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: big }, deps), /5 MB/);
        node_assert_1.strict.equal(saved.length, 0);
    });
    (0, node_test_1.it)('stores it under the order, records it and e-mails it to the buyer', async () => {
        const result = await invoice.storeProductInvoice('usta', { jobId: 'is1', pdfBase64: PDF }, deps);
        node_assert_1.strict.deepEqual(result, { ok: true, emailed: true });
        node_assert_1.strict.match(saved[0], /^productOrders\/is1\/usta\/fatura_\d+\.pdf$/);
        node_assert_1.strict.equal(writes[0].path, 'jobs/is1');
        node_assert_1.strict.equal(mails[0].toEmail, 'alici@usta-yerel-test.org');
        node_assert_1.strict.equal(mails[0].attachments?.length, 1);
    });
});
