"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const regulated_work_gate_1 = require("./regulated_work_gate");
const service_catalog_1 = require("../services/service_catalog");
const { matchIndicator, matchingSubcategory, DEDICATED_DOMAINS } = regulated_work_gate_1.__regulatedWorkGateTestHelpers;
(0, node_test_1.describe)('regulated_work_gate indicator matching (usta belge sistemi)', () => {
    (0, node_test_1.it)('DEDICATED_DOMAINS excludes pest_control/periodic_maintenance from the generic gate', () => {
        strict_1.default.ok(DEDICATED_DOMAINS.has('pest_control'));
        strict_1.default.ok(DEDICATED_DOMAINS.has('periodic_maintenance'));
    });
    (0, node_test_1.it)('matches an underscored indicator against Turkish free text (spaced form)', () => {
        const job = { description: 'Panonun topraklama hattı yenilenecek.', title: 'Elektrik işi' };
        const matched = matchIndicator(job, ['panel_yenileme', 'topraklama']);
        strict_1.default.equal(matched, 'topraklama');
    });
    (0, node_test_1.it)('returns null when no indicator keyword appears in description/title', () => {
        const job = { description: 'Priz değişecek, basit iş.', title: 'Elektrik' };
        const matched = matchIndicator(job, ['panel_yenileme', 'tesisat_yenileme', 'komple_tesisat', 'topraklama']);
        strict_1.default.equal(matched, null);
    });
    (0, node_test_1.it)('matches title text as well as description', () => {
        const job = { description: '', title: 'Doğal gaz hattı tesisatı' };
        const matched = matchIndicator(job, ['dogalgaz', 'gaz_hatti', 'yanma_sistemi', 'kombi']);
        strict_1.default.equal(matched, 'dogalgaz');
    });
    (0, node_test_1.it)('is case/diacritic tolerant (normalizeTr)', () => {
        const job = { description: 'DIŞ CEPHE boyası isteniyor, İSKELE kurulacak.', title: '' };
        const matched = matchIndicator(job, ['dis_cephe', 'iskele', 'yukseklik']);
        strict_1.default.equal(matched, 'dis_cephe');
    });
    (0, node_test_1.describe)('cross-check against real service_catalog.ts entries', () => {
        for (const [serviceId, description, expectMatch] of [
            ['elektrik', 'Elektrik panosu ve topraklama tesisatı yenilenecek.', true],
            ['elektrik', 'Sadece bir priz ve anahtar değişimi.', false],
            ['su_tesisati', 'Banyo tesisatı komple yenilenecek.', true],
            ['su_tesisati', 'Musluk damlıyor, basit tamir.', false],
            ['boya_badana', 'Dış cephe boyası, iskele gerekiyor.', true],
            ['boya_badana', 'Salon iç duvar boyası.', false],
        ]) {
            (0, node_test_1.it)(`${serviceId}: "${description}" -> matched=${expectMatch}`, () => {
                const config = (0, service_catalog_1.resolveServiceConfig)({ serviceId });
                strict_1.default.ok(config, `catalog entry missing for ${serviceId}`);
                strict_1.default.ok(config.requiredProviderDocuments.length > 0, `${serviceId} should have requiredProviderDocuments`);
                const matched = matchIndicator({ description, title: '' }, config.regulatedWorkIndicators ?? []);
                strict_1.default.equal(matched !== null, expectMatch, `description="${description}"`);
            });
        }
        (0, node_test_1.it)('cati_teras_izolasyon has no conditional indicators (whole category regulated)', () => {
            const config = (0, service_catalog_1.resolveServiceConfig)({ serviceId: 'cati_teras_izolasyon' });
            strict_1.default.ok(config);
            strict_1.default.ok(config.requiredProviderDocuments.length > 0);
            strict_1.default.equal((config.regulatedWorkIndicators ?? []).length, 0);
        });
        (0, node_test_1.it)('temizlik has no requiredProviderDocuments (normal category, spec-aligned)', () => {
            const config = (0, service_catalog_1.resolveServiceConfig)({ serviceId: 'temizlik' });
            strict_1.default.ok(config);
            strict_1.default.equal(config.requiredProviderDocuments.length, 0);
        });
    });
    (0, node_test_1.describe)('klima branches into Klima / Kombi-Doğalgaz subcategories', () => {
        const config = (0, service_catalog_1.resolveServiceConfig)({ serviceId: 'klima' });
        (0, node_test_1.it)('top-level flat fields are empty (subcategory model applies)', () => {
            strict_1.default.ok(config);
            strict_1.default.equal(config.requiredProviderDocuments.length, 0);
            strict_1.default.equal(config.regulatedSubcategories?.length, 3);
        });
        (0, node_test_1.it)('gas/kombi job text matches the kombi_dogalgaz subcategory', () => {
            const match = matchingSubcategory({ description: 'Kombi doğal gaz hattı bakımı.', title: '' }, config.regulatedSubcategories);
            strict_1.default.ok(match);
            strict_1.default.equal(match.subcategory.id, 'kombi_dogalgaz');
            strict_1.default.ok(match.subcategory.requiredProviderDocuments.length > 0);
        });
        (0, node_test_1.it)('plain AC job text does not match any credentialed subcategory', () => {
            const match = matchingSubcategory({ description: 'Klima gaz dolumu ve temizliği.', title: '' }, config.regulatedSubcategories);
            strict_1.default.equal(match, null);
        });
        (0, node_test_1.it)('normal klima montaj işi F-gaz alt uzmanlığına düşmez; ürün kapı kaydı düşer', () => {
            strict_1.default.equal(matchingSubcategory({ description: 'Split klima montajı, 12000 BTU.', title: 'Klima montaj' }, config.regulatedSubcategories), null);
            const match = matchingSubcategory({ description: 'Klima montajı (klima_fgaz_montaj)', title: 'Takılı Inverter klima' }, config.regulatedSubcategories);
            strict_1.default.equal(match?.subcategory.id, 'klima_fgaz');
            strict_1.default.deepEqual(match?.subcategory.requiredProviderDocuments, ['fgaz_mesleki_yeterlilik_belgesi']);
        });
    });
});
