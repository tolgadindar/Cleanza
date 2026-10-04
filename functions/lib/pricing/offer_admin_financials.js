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
exports.createOfferAdminFinancials = createOfferAdminFinancials;
const admin = __importStar(require("firebase-admin"));
const cleanza_pricing_1 = require("./cleanza_pricing");
const finance_config_1 = require("./finance_config");
async function createOfferAdminFinancials(offerId, offer) {
    const providerAmount = (0, cleanza_pricing_1.readProviderAmountFromOffer)(offer);
    if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
        console.error('ADMIN_FINANCE_SERVER_CREATE_SKIPPED invalid providerAmount', {
            offerId,
            providerAmount,
        });
        return;
    }
    const financeConfig = await (0, finance_config_1.readFinanceConfig)();
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, financeConfig, {
        isEmergency: offer.isEmergency === true,
    });
    const ref = admin
        .firestore()
        .collection('offers')
        .doc(offerId)
        .collection('admin_financials')
        .doc('current');
    await ref.set({
        ...(0, cleanza_pricing_1.pricingFieldsForFirestore)(pricing),
        source: 'onOfferCreated',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    console.log('ADMIN_FINANCE_SERVER_CREATE_SUCCESS', { offerId });
}
