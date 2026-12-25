"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRODUCT_PAGE_CALLABLE_REGIONS = void 0;
/**
 * The database is in Europe (eur3). A callable in us-central1 crosses the
 * ocean on every read and write, and a buyer in Turkey crosses it once more
 * to reach the callable: on 13 Dec 2026 the product page took 25 s from the
 * SMS code to the payment page with every function already awake.
 *
 * The callables that page waits on are therefore deployed in both regions
 * under the same name. The app keeps calling us-central1; the static product
 * pages (web/go/urun.html, urun-vitrin.js) call europe-west1. Same code, same
 * checks, same secrets: only the place differs.
 */
exports.PRODUCT_PAGE_CALLABLE_REGIONS = ['us-central1', 'europe-west1'];
