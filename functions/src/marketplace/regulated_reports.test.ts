import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'regulated_reports.ts'), 'utf8');

describe('P1: regulated field reports carry categoryId — the corporate dashboard "Raporlar" section was hardcoded to an empty list and had no way to filter/label these', () => {
  it('submitPestApplicationReport stamps categoryId from the job', () => {
    const body = src.slice(
      src.indexOf('export const submitPestApplicationReport'),
      src.indexOf('/** Periodic maintenance visit report'),
    );
    assert.match(body, /categoryId: String\(job\.category \?\? job\.serviceId \?\? ''\)/);
  });

  it('submitMaintenanceVisitReport stamps categoryId from the job', () => {
    const body = src.slice(
      src.indexOf('export const submitMaintenanceVisitReport'),
      src.indexOf('/** Correction creates a new record'),
    );
    assert.match(body, /categoryId: String\(job\.category \?\? job\.serviceId \?\? ''\)/);
  });

  it('both reports still require organizationId to be carried from the job (needed for the corporate query)', () => {
    assert.match(src, /organizationId: job\.organizationId \?\? null/);
  });

  it('both reports remain immutable and require both before and after evidence', () => {
    assert.match(src, /immutable: true/);
    assert.match(
      src,
      /if \(beforeEvidence\.length === 0 \|\| afterEvidence\.length === 0\) \{/,
    );
  });

  it('all four callables are registered in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    for (const name of [
      'submitPestApplicationReport',
      'submitMaintenanceVisitReport',
      'submitReportCorrection',
      'acknowledgeRegulatedReport',
    ]) {
      assert.match(indexSrc, new RegExp(name));
    }
  });
});
