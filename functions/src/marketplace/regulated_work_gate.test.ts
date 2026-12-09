import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { __regulatedWorkGateTestHelpers } from './regulated_work_gate';
import { resolveServiceConfig } from '../services/service_catalog';

const { matchIndicator, matchingSubcategory, DEDICATED_DOMAINS } = __regulatedWorkGateTestHelpers;

describe('regulated_work_gate indicator matching (usta belge sistemi)', () => {
  it('DEDICATED_DOMAINS excludes pest_control/periodic_maintenance from the generic gate', () => {
    assert.ok(DEDICATED_DOMAINS.has('pest_control'));
    assert.ok(DEDICATED_DOMAINS.has('periodic_maintenance'));
  });

  it('matches an underscored indicator against Turkish free text (spaced form)', () => {
    const job = { description: 'Panonun topraklama hattı yenilenecek.', title: 'Elektrik işi' };
    const matched = matchIndicator(job, ['panel_yenileme', 'topraklama']);
    assert.equal(matched, 'topraklama');
  });

  it('returns null when no indicator keyword appears in description/title', () => {
    const job = { description: 'Priz değişecek, basit iş.', title: 'Elektrik' };
    const matched = matchIndicator(job, ['panel_yenileme', 'tesisat_yenileme', 'komple_tesisat', 'topraklama']);
    assert.equal(matched, null);
  });

  it('matches title text as well as description', () => {
    const job = { description: '', title: 'Doğal gaz hattı tesisatı' };
    const matched = matchIndicator(job, ['dogalgaz', 'gaz_hatti', 'yanma_sistemi', 'kombi']);
    assert.equal(matched, 'dogalgaz');
  });

  it('is case/diacritic tolerant (normalizeTr)', () => {
    const job = { description: 'DIŞ CEPHE boyası isteniyor, İSKELE kurulacak.', title: '' };
    const matched = matchIndicator(job, ['dis_cephe', 'iskele', 'yukseklik']);
    assert.equal(matched, 'dis_cephe');
  });

  describe('cross-check against real service_catalog.ts entries', () => {
    for (const [serviceId, description, expectMatch] of [
      ['elektrik', 'Elektrik panosu ve topraklama tesisatı yenilenecek.', true],
      ['elektrik', 'Sadece bir priz ve anahtar değişimi.', false],
      ['su_tesisati', 'Banyo tesisatı komple yenilenecek.', true],
      ['su_tesisati', 'Musluk damlıyor, basit tamir.', false],
      ['boya_badana', 'Dış cephe boyası, iskele gerekiyor.', true],
      ['boya_badana', 'Salon iç duvar boyası.', false],
    ] as const) {
      it(`${serviceId}: "${description}" -> matched=${expectMatch}`, () => {
        const config = resolveServiceConfig({ serviceId });
        assert.ok(config, `catalog entry missing for ${serviceId}`);
        assert.ok(config!.requiredProviderDocuments.length > 0, `${serviceId} should have requiredProviderDocuments`);
        const matched = matchIndicator({ description, title: '' }, config!.regulatedWorkIndicators ?? []);
        assert.equal(matched !== null, expectMatch, `description="${description}"`);
      });
    }

    it('cati_teras_izolasyon has no conditional indicators (whole category regulated)', () => {
      const config = resolveServiceConfig({ serviceId: 'cati_teras_izolasyon' });
      assert.ok(config);
      assert.ok(config!.requiredProviderDocuments.length > 0);
      assert.equal((config!.regulatedWorkIndicators ?? []).length, 0);
    });

    it('temizlik has no requiredProviderDocuments (normal category, spec-aligned)', () => {
      const config = resolveServiceConfig({ serviceId: 'temizlik' });
      assert.ok(config);
      assert.equal(config!.requiredProviderDocuments.length, 0);
    });
  });

  describe('klima branches into Klima / Kombi-Doğalgaz subcategories', () => {
    const config = resolveServiceConfig({ serviceId: 'klima' })!;

    it('top-level flat fields are empty (subcategory model applies)', () => {
      assert.ok(config);
      assert.equal(config.requiredProviderDocuments.length, 0);
      assert.equal(config.regulatedSubcategories?.length, 3);
    });

    it('gas/kombi job text matches the kombi_dogalgaz subcategory', () => {
      const match = matchingSubcategory(
        { description: 'Kombi doğal gaz hattı bakımı.', title: '' },
        config.regulatedSubcategories!,
      );
      assert.ok(match);
      assert.equal(match!.subcategory.id, 'kombi_dogalgaz');
      assert.ok(match!.subcategory.requiredProviderDocuments.length > 0);
    });

    it('plain AC job text does not match any credentialed subcategory', () => {
      const match = matchingSubcategory(
        { description: 'Klima gaz dolumu ve temizliği.', title: '' },
        config.regulatedSubcategories!,
      );
      assert.equal(match, null);
    });

    it('normal klima montaj işi F-gaz alt uzmanlığına düşmez; ürün kapı kaydı düşer', () => {
      assert.equal(
        matchingSubcategory({ description: 'Split klima montajı, 12000 BTU.', title: 'Klima montaj' }, config.regulatedSubcategories!),
        null,
      );
      const match = matchingSubcategory(
        { description: 'Klima montajı (klima_fgaz_montaj)', title: 'Takılı Inverter klima' },
        config.regulatedSubcategories!,
      );
      assert.equal(match?.subcategory.id, 'klima_fgaz');
      assert.deepEqual(match?.subcategory.requiredProviderDocuments, ['fgaz_mesleki_yeterlilik_belgesi']);
    });
  });
});
