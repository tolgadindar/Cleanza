import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { assertLocationAllowed } from './corporate_recurring_system';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'corporate_recurring_system.ts'), 'utf8');

describe('P0: branch/location isolation — assertLocationAllowed', () => {
  it('allows unrestricted roles (empty allowedLocationIds) to act on any location', () => {
    assert.doesNotThrow(() =>
      assertLocationAllowed({ permissions: { allowedLocationIds: [] } }, 'loc_a'),
    );
    assert.doesNotThrow(() =>
      assertLocationAllowed({ permissions: {} }, 'loc_a'),
    );
  });

  it('allows a scoped member to act on their own allowed location', () => {
    assert.doesNotThrow(() =>
      assertLocationAllowed(
        { permissions: { allowedLocationIds: ['loc_a', 'loc_b'] } },
        'loc_a',
      ),
    );
  });

  it('rejects a scoped member acting on a different branch location', () => {
    assert.throws(() =>
      assertLocationAllowed(
        { permissions: { allowedLocationIds: ['loc_a'] } },
        'loc_b',
      ),
    );
  });
});

describe('P0: cumulative corporate budget enforcement is wired at approval time', () => {
  it('createCorporateRequest enforces branch/location scoping before creating a request', () => {
    const body = src.slice(
      src.indexOf('export const createCorporateRequest'),
      src.indexOf('export const approveCorporateRequest'),
    );
    assert.match(body, /assertLocationAllowed\(membership, serviceLocationId\)/);
  });

  it('approveCorporateRequest enforces branch/location scoping and cumulative budget before reserving spend', () => {
    const body = src.slice(
      src.indexOf('export const approveCorporateRequest'),
      src.indexOf('export const recordCorporateServiceReport'),
    );
    assert.match(body, /assertLocationAllowed\(membership, serviceLocationId\)/);
    assert.match(body, /assertCumulativeBudget\(\{/);
  });

  it('the cumulative budget helper rejects on monthly, location, and category overage', () => {
    const body = src.slice(
      src.indexOf('async function assertCumulativeBudget'),
      src.indexOf('export const createCorporateRequest'),
    );
    assert.match(body, /MONTHLY_BUDGET_EXCEEDED/);
    assert.match(body, /LOCATION_BUDGET_EXCEEDED/);
    assert.match(body, /CATEGORY_BUDGET_EXCEEDED/);
  });

  it('the cumulative check sums only reserved/consumed reservations for the current organization', () => {
    const body = src.slice(
      src.indexOf('export async function assertCumulativeBudget'),
      src.indexOf('export const createCorporateRequest'),
    );
    assert.match(body, /where\('organizationId', '==', organizationId\)/);
    assert.match(body, /where\('status', 'in', \['reserved', 'consumed'\]\)/);
    assert.match(body, /where\('createdAt', '>=', monthStart\)/);
  });

  it('supports excluding a reservation from the sum, so a job can be re-checked against its own final amount instead of double-counting its estimate', () => {
    const body = src.slice(
      src.indexOf('export async function assertCumulativeBudget'),
      src.indexOf('export const createCorporateRequest'),
    );
    assert.match(body, /excludeReservationId\?: string/);
    assert.match(body, /if \(excludeReservationId && doc\.id === excludeReservationId\) continue;/);
  });
});
