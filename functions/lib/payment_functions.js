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
exports.getPaytrToken = exports.approvePayment = exports.verifyPayment = exports.initializePayment = exports.createSubMerchant = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
// Iyzipay require because it lacks proper TS types usually
const Iyzipay = require('iyzipay');
// Iyzipay Configuration
// ==========================================
// 1. DEVELOPMENT (SANDBOX):
//    - apiKey: 'sandbox-...' (Get from https://sandbox-iyzipay.com)
//    - secretKey: 'sandbox-...'
//    - uri: 'https://sandbox-api.iyzipay.com'
//
// 2. PRODUCTION (LIVE): 
//    - apiKey: '...' (Get from https://merchant.iyzipay.com after approval)
//    - secretKey: '...'
//    - uri: 'https://api.iyzipay.com'
// ==========================================
// CURRENT CONFIGURATION (Change this when going live)
const IYZICO_CONFIG = {
    apiKey: 'sandbox-....', // <--- REPLACE THIS LATER
    secretKey: 'sandbox-....', // <--- REPLACE THIS LATER
    uri: 'https://sandbox-api.iyzipay.com'
};
const iyzipay = new Iyzipay(IYZICO_CONFIG);
// Helper to get DB instance lazily to avoid "default app does not exist" error immediately on load
const getDb = () => admin.firestore();
// 1. Create Sub Merchant (Usta Kaydı)
exports.createSubMerchant = (0, https_1.onCall)(async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
    }
    const { name, surname, email, gsmNumber, iban, address, identityNumber, // TCKN
    taxOffice, taxNumber } = request.data;
    const userId = request.auth.uid;
    const isCompany = !!taxNumber; // Vergi no varsa şirket, yoksa şahıs
    const requestBody = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: userId,
        subMerchantExternalId: userId,
        subMerchantType: isCompany ? Iyzipay.SUB_MERCHANT_TYPE.PRIVATE_COMPANY : Iyzipay.SUB_MERCHANT_TYPE.PERSONAL,
        address: address || 'N/A',
        taxOffice: isCompany ? taxOffice : undefined, // Şahıs için opsiyonel
        legalCompanyTitle: isCompany ? name : undefined, // Şahıs için ad soyad kullanılır genelde ama iyzico dökümanına göre değişir.
        email: email,
        gsmNumber: gsmNumber,
        name: name, // Şirket yetkilisi veya şahıs adı
        contactName: name, // İletişim kurulacak kişi
        surname: surname,
        identityNumber: identityNumber, // TCKN zorunlu (Şahıs için)
        iban: iban,
        currency: Iyzipay.CURRENCY.TRY,
    };
    return new Promise((resolve, reject) => {
        iyzipay.subMerchant.create(requestBody, async (err, result) => {
            if (err) {
                reject(new https_1.HttpsError('internal', err.message));
            }
            else {
                if (result.status === 'success') {
                    // Başarılı, subMerchantKey'i kaydet
                    const subMerchantKey = result.subMerchantKey;
                    await getDb().collection('users').doc(userId).update({
                        'paymentInfo.subMerchantKey': subMerchantKey,
                        'paymentInfo.isVerified': true,
                        'paymentInfo.updatedAt': admin.firestore.FieldValue.serverTimestamp()
                    });
                    resolve({ success: true, subMerchantKey });
                }
                else {
                    // Iyzico hatası
                    reject(new https_1.HttpsError('invalid-argument', result.errorMessage));
                }
            }
        });
    });
});
// 2. Initialize Payment (Ödeme Başlatma)
exports.initializePayment = (0, https_1.onCall)(async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş yapmalısınız.');
    }
    const { jobId, price } = request.data;
    // Job bilgisini çek
    const jobDoc = await getDb().collection('jobs').doc(jobId).get();
    if (!jobDoc.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    }
    const jobData = jobDoc.data();
    const providerId = jobData?.providerId;
    if (!providerId) {
        throw new https_1.HttpsError('failed-precondition', 'Bu işin atandığı bir usta yok.');
    }
    // Usta (Sub-merchant) bilgisini çek
    const providerDoc = await getDb().collection('users').doc(providerId).get();
    const providerData = providerDoc.data();
    const subMerchantKey = providerData?.paymentInfo?.subMerchantKey;
    if (!subMerchantKey) {
        throw new https_1.HttpsError('failed-precondition', 'Ustanın ödeme hesabı (Sub-merchant) tanımlı değil.');
    }
    // Komisyon Oranını Çek
    // Komisyon Hesaplama (Dinamik)
    const settingsDoc = await getDb().collection('system_settings').doc('config').get();
    const settings = settingsDoc.data() || {};
    const ranges = settings.commissionRanges || [];
    const locationRates = settings.locationRates || {};
    const defaultPercent = settings.commissionRate || 10;
    const totalPrice = Number(price);
    // 1. Fiyat Aralığı Bul
    // Örn: 0-5000 -> 300 TL
    let baseFee = 0;
    let percentFee = 0;
    const matchedRange = ranges.find((r) => totalPrice >= r.min && totalPrice < r.max);
    if (matchedRange) {
        baseFee = Number(matchedRange.fee) || 0;
        percentFee = Number(matchedRange.percent) || 0;
    }
    else {
        // Aralık yoksa eski usul sadece yüzde al
        percentFee = defaultPercent;
    }
    // 2. Ham Komisyon
    const rawCommission = baseFee + (totalPrice * percentFee / 100);
    // 3. KDV Ekle (Lokasyon Bazlı)
    const jobCity = jobData?.city;
    // Şehir eşleşmesi yoksa 'default', o da yoksa 20%
    const vatRate = (jobCity && locationRates[jobCity]) ?? locationRates['default'] ?? 20;
    const vatAmount = rawCommission * (vatRate / 100);
    const totalCommission = rawCommission + vatAmount;
    // Ustanın Alacağı
    let subMerchantPrice = totalPrice - totalCommission;
    // Eksiye düşerse 0 (Hata vermemesi için)
    if (subMerchantPrice < 0)
        subMerchantPrice = 0;
    const requestBody = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: jobId,
        price: totalPrice.toFixed(2),
        paidPrice: totalPrice.toFixed(2),
        currency: Iyzipay.CURRENCY.TRY,
        basketId: jobId,
        paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
        callbackUrl: 'https://google.com', // Mobile app için dummy, sonucu dinleyeceğiz veya deep link
        enabledInstallments: [1, 2, 3, 6, 9],
        buyer: {
            id: request.auth.uid,
            name: request.auth.token.name || 'Misafir',
            surname: 'Musteri',
            gsmNumber: '+905555555555',
            email: request.auth.token.email || 'email@email.com',
            identityNumber: '11111111111',
            lastLoginDate: '2023-01-01 12:00:00',
            registrationDate: '2023-01-01 12:00:00',
            registrationAddress: 'N/A',
            ip: '85.34.78.112',
            city: 'Istanbul',
            country: 'Turkey',
            zipCode: '34732',
        },
        shippingAddress: {
            contactName: 'Musteri',
            city: 'Istanbul',
            country: 'Turkey',
            address: 'N/A',
            zipCode: '34732',
        },
        billingAddress: {
            contactName: 'Musteri',
            city: 'Istanbul',
            country: 'Turkey',
            address: 'N/A',
            zipCode: '34732',
        },
        basketItems: [
            {
                id: jobId,
                name: 'Hizmet Bedeli',
                category1: 'Hizmet',
                itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
                price: totalPrice.toFixed(2),
                subMerchantKey: subMerchantKey, // PARANIN GİDECEĞİ USTA
                subMerchantPrice: subMerchantPrice.toFixed(2) // USTANIN ALACAĞI TUTAR (Komisyon düşülmüş)
            },
        ],
    };
    return new Promise((resolve, reject) => {
        iyzipay.checkoutFormInitialize.create(requestBody, (err, result) => {
            if (err) {
                reject(new https_1.HttpsError('internal', err.message));
            }
            else {
                if (result.status === 'success') {
                    resolve({
                        html: result.checkoutFormContent,
                        token: result.token,
                        paymentPageUrl: result.paymentPageUrl // Bazı versiyonlarda döner
                    });
                }
                else {
                    reject(new https_1.HttpsError('invalid-argument', result.errorMessage));
                }
            }
        });
    });
});
// 3. Verify Payment
exports.verifyPayment = (0, https_1.onCall)(async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const { token, jobId } = request.data;
    const requestBody = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: jobId,
        token: token,
    };
    return new Promise((resolve, reject) => {
        iyzipay.checkoutForm.retrieve(requestBody, async (err, result) => {
            if (err) {
                reject(new https_1.HttpsError('internal', err.message));
            }
            else {
                if (result.status === 'success' && result.paymentStatus === 'SUCCESS') {
                    const paymentId = result.paymentId;
                    const paidPrice = result.paidPrice;
                    await getDb().collection('jobs').doc(jobId).update({
                        paymentStatus: 'odemeAlindi',
                        paymentStage: 'inProgress',
                        status: 'active',
                        updatedAt: admin.firestore.FieldValue.serverTimestamp()
                    });
                    await getDb().collection('payments').add({
                        jobId: jobId,
                        customerId: request.auth?.uid,
                        paymentId: paymentId,
                        amount: Number(paidPrice),
                        status: 'pending_approval',
                        token: token,
                        createdAt: admin.firestore.FieldValue.serverTimestamp()
                    });
                    resolve({ success: true, paymentId });
                }
                else {
                    reject(new https_1.HttpsError('invalid-argument', 'Ödeme doğrulanamadı.'));
                }
            }
        });
    });
});
// 4. Approve Payment
exports.approvePayment = (0, https_1.onCall)(async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const { jobId } = request.data;
    const paymentSnapshot = await getDb().collection('payments')
        .where('jobId', '==', jobId)
        .where('status', '==', 'pending_approval')
        .limit(1)
        .get();
    if (paymentSnapshot.empty)
        throw new https_1.HttpsError('not-found', 'Onaylanacak ödeme yok.');
    const paymentDoc = paymentSnapshot.docs[0];
    const paymentTransactionId = paymentDoc.data().paymentId;
    const requestBody = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: jobId,
        paymentTransactionId: paymentTransactionId,
    };
    return new Promise((resolve, reject) => {
        iyzipay.approval.create(requestBody, async (err, result) => {
            if (err) {
                reject(new https_1.HttpsError('internal', err.message));
            }
            else {
                if (result.status === 'success') {
                    await paymentDoc.ref.update({ status: 'success', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
                    await getDb().collection('jobs').doc(jobId).update({
                        paymentStatus: 'isTamamlandi',
                        paymentStage: 'released',
                        status: 'completed',
                        completedDate: admin.firestore.FieldValue.serverTimestamp(),
                        updatedAt: admin.firestore.FieldValue.serverTimestamp()
                    });
                    resolve({ success: true });
                }
                else {
                    reject(new https_1.HttpsError('internal', 'Iyzico hatası: ' + result.errorMessage));
                }
            }
        });
    });
});
// 5. Get PayTR Token (Secure Backend)
exports.getPaytrToken = (0, https_1.onCall)(async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    }
    const { amount, userEmail, userName, userAddress, userPhone, merchantOid, } = request.data;
    // Basic validation
    if (!amount || !userEmail || !merchantOid) {
        throw new https_1.HttpsError('invalid-argument', 'Eksik parametreler.');
    }
    // --- CONFIGURATION ---
    // TODO: Replace with real keys from PayTR Merchant Panel
    const merchantId = 'REPLACE_WITH_REAL_ID';
    const merchantKey = 'REPLACE_WITH_REAL_KEY';
    const merchantSalt = 'REPLACE_WITH_REAL_SALT';
    const userIp = request.rawRequest.ip || '127.0.0.1';
    const paymentAmount = Math.floor(Number(amount) * 100); // PayTR expects integer (e.g. 9.99 -> 999) NOT just string format sometimes depending on api type, but standard documentation says 9.99. 
    // Wait, re-reading PayTR docs commonly: payment_amount should be 9.99 format string for iFrame API mostly, 
    // BUT the hashing requires it to be consistent. 
    // CleanZa legacy code used (amount * 100).toInt(). 
    // Let's stick to standard PayTR iframe documentation: "9.99" passed as string usually.
    // HOWEVER, many integrations use *100.
    // Let's follow the previous client-side logic to be safe if that was the intention, 
    // but looking at `paytr_service.dart` it was `(amount * 100).toInt()`.
    // AND it sent `payment_amount: paymentAmount.toString()` where paymentAmount was Int.
    // So it was sending "1050" for 10.50 TL. This implies PayTR Model 1 (or specific integration).
    // We will preserve that logic: Send integer string "1050".
    const paymentAmountStr = paymentAmount.toString();
    const userBasket = [
        ['Hizmet Ödemesi', Number(amount).toFixed(2), 1],
    ];
    const userBasketJson = JSON.stringify(userBasket);
    const debugOn = '1';
    const noInstallment = '0';
    const maxInstallment = '0';
    const currency = 'TL';
    const testMode = '1';
    const timeoutLimit = '300';
    // HASH GENERATION
    // HASH = base64(hmac_sha256(merchant_id + user_ip + merchant_oid + email + payment_amount + user_basket + no_installment + max_installment + currency + test_mode, merchant_salt), merchant_key)
    const rawString = merchantId +
        userIp +
        merchantOid +
        userEmail +
        paymentAmountStr +
        userBasketJson +
        noInstallment +
        maxInstallment +
        currency +
        testMode;
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', merchantKey);
    hmac.update(rawString + merchantSalt);
    const paytrToken = hmac.digest('base64');
    // API REQUEST
    const details = {
        merchant_id: merchantId,
        user_ip: userIp,
        merchant_oid: merchantOid,
        email: userEmail,
        payment_amount: paymentAmountStr,
        paytr_token: paytrToken,
        user_basket: userBasketJson,
        debug_on: debugOn,
        no_installment: noInstallment,
        max_installment: maxInstallment,
        user_name: userName || 'Musteri',
        user_address: userAddress || 'Adres yok',
        user_phone: userPhone || '5555555555',
        merchant_ok_url: 'https://www.cleanza.com/payment/success',
        merchant_fail_url: 'https://www.cleanza.com/payment/fail',
        timeout_limit: timeoutLimit,
        currency: currency,
        test_mode: testMode,
    };
    // Convert object to URLSearchParams for x-www-form-urlencoded
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(details)) {
        params.append(key, value);
    }
    try {
        const response = await fetch('https://www.paytr.com/odeme/api/get-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        });
        const result = await response.json();
        if (result.status === 'success') {
            return { token: result.token };
        }
        else {
            throw new https_1.HttpsError('internal', `PayTR Error: ${result.reason}`);
        }
    }
    catch (err) {
        console.error('PayTR fetch error:', err);
        throw new https_1.HttpsError('internal', err.message);
    }
});
