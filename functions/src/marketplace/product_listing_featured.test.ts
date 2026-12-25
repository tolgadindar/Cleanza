import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// In-memory Firestore: just what the featured switch reads and writes.
const DELETE = Symbol('delete');
const store = new Map<string, Record<string, unknown>>();
const fakeDb = {
  collection: (name: string) => ({
    doc: (id: string) => ({
      get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
      set: async (data: Record<string, unknown>) => {
        const next: Record<string, unknown> = { ...(store.get(`${name}/${id}`) ?? {}), ...data };
        for (const [key, value] of Object.entries(next)) if (value === DELETE) delete next[key];
        store.set(`${name}/${id}`, next);
      },
    }),
  }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now', delete: () => DELETE });

const audits: Record<string, unknown>[] = [];
const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async (request: { auth?: { uid?: string } }) => {
  if (!request.auth?.uid) throw new Error('Giriş gerekli.');
  return { uid: request.auth.uid, permissions: request.auth.uid === 'yetkili' ? ['providers.approve'] : [] };
};
staff.assertStaffPermission = (ctx: { permissions: string[] }, permission: string) => {
  if (!ctx.permissions.includes(permission)) throw new Error('Bu işlem için yetkiniz yok.');
};
staff.writeStaffAudit = async (entry: Record<string, unknown>) => void audits.push(entry);

const { setProductListingFeatured } = require('./product_catalog') as typeof import('./product_catalog');
/* eslint-enable @typescript-eslint/no-var-requires */
const call = (uid: string | null, data: Record<string, unknown>) =>
  setProductListingFeatured.run({ auth: uid ? { uid } : undefined, data } as never);

describe('staff put a product at the front of the shop window', () => {
  beforeEach(() => {
    store.clear();
    audits.length = 0;
    store.set('productListings/ilan1', { status: 'active', providerId: 'usta1', title: 'Avize' });
  });

  it('marks a live product, with who did it, and records it', async () => {
    assert.deepEqual(await call('yetkili', { listingId: 'ilan1', featured: true, rank: 2 }), { ok: true, featured: true });
    assert.deepEqual(store.get('productListings/ilan1'), {
      status: 'active', providerId: 'usta1', title: 'Avize',
      featured: true, featuredRank: 2, featuredAt: 'now', featuredBy: 'yetkili',
    });
    assert.equal(audits[0].eventType, 'product_listing_featured');
    assert.equal(audits[0].listingId, 'ilan1');
  });

  it('takes it back and leaves nothing behind', async () => {
    await call('yetkili', { listingId: 'ilan1', featured: true, rank: 2 });
    await call('yetkili', { listingId: 'ilan1', featured: false });
    assert.deepEqual(store.get('productListings/ilan1'), {
      status: 'active', providerId: 'usta1', title: 'Avize', featured: false,
    });
  });

  it('refuses anyone without the review permission, and a visitor', async () => {
    await assert.rejects(call('baska_personel', { listingId: 'ilan1', featured: true }), /yetkiniz yok/);
    await assert.rejects(call(null, { listingId: 'ilan1', featured: true }), /Giriş gerekli/);
    assert.equal(store.get('productListings/ilan1')?.featured, undefined);
    assert.equal(audits.length, 0);
  });

  it('refuses a product that is not live, a bad rank and a missing decision', async () => {
    store.set('productListings/bekleyen', { status: 'pending_review', providerId: 'usta1' });
    await assert.rejects(call('yetkili', { listingId: 'bekleyen', featured: true }), /yayındaki ürün/);
    await assert.rejects(call('yetkili', { listingId: 'ilan1', featured: true, rank: 0 }), /1 ile 999/);
    await assert.rejects(call('yetkili', { listingId: 'ilan1', featured: 'true' }), /gerekli/);
    await assert.rejects(call('yetkili', { listingId: 'yok', featured: true }), /bulunamadı/);
    // Taking a product back works whatever its state.
    await call('yetkili', { listingId: 'bekleyen', featured: false });
    assert.equal(store.get('productListings/bekleyen')?.featured, false);
  });

  it('is the only way: the listing rules give clients no write, and sellers cannot set it', () => {
    const rules = readFileSync(join(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');
    const block = rules.slice(rules.indexOf('match /productListings/{listingId}'));
    assert.match(block.slice(0, block.indexOf('match /private/')), /allow (create, update, delete|write): if false/);
    const catalog = readFileSync(join(__dirname, '..', '..', 'src', 'marketplace', 'product_order_core.ts'), 'utf8');
    assert.doesNotMatch(catalog, /featured/);
  });
});
