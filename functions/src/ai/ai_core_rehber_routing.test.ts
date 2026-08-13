import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyCustomerIntent } from '../ai/ai_core';

describe('classifyCustomerIntent 12-category routing', () => {
  it('maps plumbing phrase', () => {
    const r = classifyCustomerIntent('Musluk akıtıyor');
    assert.equal(r.category, 'Su Tesisatı');
    assert.ok(r.confidence >= 0.8);
  });

  it('maps pest phrase', () => {
    const r = classifyCustomerIntent('Evde hamam böceği var');
    assert.equal(r.category, 'İlaçlama / Haşere');
  });

  it('maps painting phrase', () => {
    const r = classifyCustomerIntent('Duvar boyatacağım');
    assert.equal(r.category, 'Boya/Badana');
  });

  it('maps hvac phrase', () => {
    const r = classifyCustomerIntent('Klima bakımı');
    assert.equal(r.category, 'Kombi ve Klima');
  });

  it('ambiguous text has no forced cleaning category', () => {
    const r = classifyCustomerIntent('yardım lazım');
    assert.notEqual(r.category, 'Temizlik');
    assert.equal(r.intent, 'ambiguous');
  });
});
