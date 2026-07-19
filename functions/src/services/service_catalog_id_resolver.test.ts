import assert from 'assert';
import {
  displayNameTr,
  normalizeRequirementList,
  resolveCanonicalServiceId,
} from './service_catalog_id_resolver';

function run() {
  assert.strictEqual(resolveCanonicalServiceId('demolition'), 'kirim_sokum');
  assert.strictEqual(resolveCanonicalServiceId('removal'), 'moloz_nakliye');
  assert.deepStrictEqual(
    normalizeRequirementList(['demolition,removal']),
    ['kirim_sokum', 'moloz_nakliye'],
  );
  assert.ok(!displayNameTr('demolition').toLowerCase().includes('demolition'));
  assert.ok(displayNameTr('demolition').includes('Kırım'));
  assert.ok(displayNameTr('removal').includes('Moloz'));
  console.log('service_catalog_id_resolver tests passed');
}

run();
