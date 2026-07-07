"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notifyJobCreated = notifyJobCreated;
exports.notifyOfferReceived = notifyOfferReceived;
exports.notifyOfferAccepted = notifyOfferAccepted;
exports.notifyJobStatusChanged = notifyJobStatusChanged;
exports.notifyMessageReceived = notifyMessageReceived;
exports.notifyProviderApplicationStatus = notifyProviderApplicationStatus;
exports.notifyPaymentStatus = notifyPaymentStatus;
const notification_engine_1 = require("./notification_engine");
const event_catalog_1 = require("./event_catalog");
async function notifyJobCreated(params) {
    const copy = event_catalog_1.EVENT_COPY.jobCreated;
    await (0, notification_engine_1.createNotificationForUser)(params.customerId, 'jobCreated', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        actionRoute: copy.actionRoute,
    }, {
        notificationId: `${params.customerId}_jobCreated_${params.jobId}`,
    });
}
async function notifyOfferReceived(params) {
    const copy = event_catalog_1.EVENT_COPY.offerReceived;
    await (0, notification_engine_1.createNotificationForUser)(params.customerId, 'offerReceived', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        actionRoute: copy.actionRoute,
    }, {
        notificationId: `${params.customerId}_offerReceived_${params.offerId}`,
    });
}
async function notifyOfferAccepted(params) {
    const copy = event_catalog_1.EVENT_COPY.offerAccepted;
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'offerAccepted', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedOfferId: params.offerId,
        actionRoute: copy.actionRoute,
    });
}
async function notifyJobStatusChanged(params) {
    const copy = event_catalog_1.EVENT_COPY.jobStatusChanged;
    await (0, notification_engine_1.createNotificationForUser)(params.userId, 'jobStatusChanged', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        actionRoute: copy.actionRoute,
    });
}
async function notifyMessageReceived(params) {
    const copy = event_catalog_1.EVENT_COPY.messageReceived;
    await (0, notification_engine_1.createNotificationForUser)(params.receiverId, 'messageReceived', {
        title: copy.title,
        body: copy.body,
        relatedChatId: params.chatId,
        actionRoute: copy.actionRoute,
    });
}
async function notifyProviderApplicationStatus(params) {
    const copy = event_catalog_1.EVENT_COPY.providerApplicationStatus;
    await (0, notification_engine_1.createNotificationForUser)(params.providerId, 'providerApplicationStatus', {
        title: copy.title,
        body: copy.body,
        actionRoute: copy.actionRoute,
    });
}
async function notifyPaymentStatus(params) {
    const copy = event_catalog_1.EVENT_COPY.paymentStatus;
    await (0, notification_engine_1.createNotificationForUser)(params.customerId, 'paymentStatus', {
        title: copy.title,
        body: copy.body,
        relatedJobId: params.jobId,
        relatedPaymentId: params.paymentId,
        actionRoute: copy.actionRoute,
    });
}
