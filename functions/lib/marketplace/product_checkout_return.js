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
exports.PRODUCT_PAGE_ORIGIN = void 0;
exports.afterProductCheckout = afterProductCheckout;
/**
 * What happens after iyzico sends the buyer back for a product order: a failed
 * payment frees the appointment, and a buyer who came from the ad page is
 * returned to that page's result screen. Every other payment is left alone.
 */
const admin = __importStar(require("firebase-admin"));
const product_order_core_1 = require("./product_order_core");
const product_install_slots_1 = require("./product_install_slots");
/** The usta/app hosting site serves the static ad pages (web/go). */
exports.PRODUCT_PAGE_ORIGIN = 'https://cleanza-app-35ca2.web.app';
async function afterProductCheckout(outcome) {
    const jobId = String(outcome.jobId ?? '');
    if (!jobId)
        return null;
    const job = (await admin.firestore().collection('jobs').doc(jobId).get()).data() ?? {};
    if (!(0, product_order_core_1.isProductInstallJob)(job))
        return null;
    const order = (job.productOrder ?? {});
    // A payment under fraud review may still go through, so its window stays held.
    const slot = (0, product_install_slots_1.requestedSlotOf)(job);
    if (!outcome.ok && outcome.state !== 'fraud_review' && job.isPaid !== true && slot) {
        await (0, product_install_slots_1.releaseInstallSlot)(String(job.acceptedProviderId ?? ''), jobId, slot);
    }
    if (order.source !== 'ad_page')
        return null;
    return `${exports.PRODUCT_PAGE_ORIGIN}/go/urun-sonuc?ok=${outcome.ok ? 1 : 0}&siparis=${encodeURIComponent(jobId)}`;
}
