"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
// In-memory Firestore: just what the featured switch reads and writes.
const DELETE = Symbol('delete');
const store = new Map();
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ({
            get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
            set: async (data) => {
                const next = { ...(store.get(`${name}/${id}`) ?? {}), ...data };
                for (const [key, value] of Object.entries(next))
                    if (value === DELETE)
                        delete next[key];
                store.set(`${name}/${id}`, next);
            },
        }),
    }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now', delete: () => DELETE });
const audits = [];
const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async (request) => {
    if (!request.auth?.uid)
        throw new Error('Giriş gerekli.');
    return { uid: request.auth.uid, permissions: request.auth.uid === 'yetkili' ? ['providers.approve'] : [] };
};
staff.assertStaffPermission = (ctx, permission) => {
    if (!ctx.permissions.includes(permission))
        throw new Error('Bu işlem için yetkiniz yok.');
};
staff.writeStaffAudit = async (entry) => void audits.push(entry);
const { setProductListingFeatured } = require('./product_catalog');
/* eslint-enable @typescript-eslint/no-var-requires */
const call = (uid, data) => setProductListingFeatured.run({ auth: uid ? { uid } : undefined, data });
(0, node_test_1.describe)('staff put a product at the front of the shop window', () => {
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        audits.length = 0;
        store.set('productListings/ilan1', { status: 'active', providerId: 'usta1', title: 'Avize' });
    });
    (0, node_test_1.it)('marks a live product, with who did it, and records it', async () => {
        node_assert_1.strict.deepEqual(await call('yetkili', { listingId: 'ilan1', featured: true, rank: 2 }), { ok: true, featured: true });
        node_assert_1.strict.deepEqual(store.get('productListings/ilan1'), {
            status: 'active', providerId: 'usta1', title: 'Avize',
            featured: true, featuredRank: 2, featuredAt: 'now', featuredBy: 'yetkili',
        });
        node_assert_1.strict.equal(audits[0].eventType, 'product_listing_featured');
        node_assert_1.strict.equal(audits[0].listingId, 'ilan1');
    });
    (0, node_test_1.it)('takes it back and leaves nothing behind', async () => {
        await call('yetkili', { listingId: 'ilan1', featured: true, rank: 2 });
        await call('yetkili', { listingId: 'ilan1', featured: false });
        node_assert_1.strict.deepEqual(store.get('productListings/ilan1'), {
            status: 'active', providerId: 'usta1', title: 'Avize', featured: false,
        });
    });
    (0, node_test_1.it)('refuses anyone without the review permission, and a visitor', async () => {
        await node_assert_1.strict.rejects(call('baska_personel', { listingId: 'ilan1', featured: true }), /yetkiniz yok/);
        await node_assert_1.strict.rejects(call(null, { listingId: 'ilan1', featured: true }), /Giriş gerekli/);
        node_assert_1.strict.equal(store.get('productListings/ilan1')?.featured, undefined);
        node_assert_1.strict.equal(audits.length, 0);
    });
    (0, node_test_1.it)('refuses a product that is not live, a bad rank and a missing decision', async () => {
        store.set('productListings/bekleyen', { status: 'pending_review', providerId: 'usta1' });
        await node_assert_1.strict.rejects(call('yetkili', { listingId: 'bekleyen', featured: true }), /yayındaki ürün/);
        await node_assert_1.strict.rejects(call('yetkili', { listingId: 'ilan1', featured: true, rank: 0 }), /1 ile 999/);
        await node_assert_1.strict.rejects(call('yetkili', { listingId: 'ilan1', featured: 'true' }), /gerekli/);
        await node_assert_1.strict.rejects(call('yetkili', { listingId: 'yok', featured: true }), /bulunamadı/);
        // Taking a product back works whatever its state.
        await call('yetkili', { listingId: 'bekleyen', featured: false });
        node_assert_1.strict.equal(store.get('productListings/bekleyen')?.featured, false);
    });
    (0, node_test_1.it)('is the only way: the listing rules give clients no write, and sellers cannot set it', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');
        const block = rules.slice(rules.indexOf('match /productListings/{listingId}'));
        node_assert_1.strict.match(block.slice(0, block.indexOf('match /private/')), /allow (create, update, delete|write): if false/);
        const catalog = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'product_order_core.ts'), 'utf8');
        node_assert_1.strict.doesNotMatch(catalog, /featured/);
    });
});
