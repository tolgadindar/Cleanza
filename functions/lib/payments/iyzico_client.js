"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createIyzicoClient = createIyzicoClient;
exports.promisifyIyzico = promisifyIyzico;
exports.initializeCheckoutForm = initializeCheckoutForm;
exports.retrieveCheckoutForm = retrieveCheckoutForm;
exports.callIyzico = callIyzico;
const iyzico_config_1 = require("./iyzico_config");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');
function createIyzicoClient(config) {
    const resolved = config ?? (0, iyzico_config_1.readIyzicoConfig)();
    return new Iyzipay({
        apiKey: resolved.apiKey,
        secretKey: resolved.secretKey,
        uri: resolved.baseUrl,
    });
}
function promisifyIyzico(fn) {
    return new Promise((resolve, reject) => {
        fn((err, result) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(result);
        });
    });
}
async function initializeCheckoutForm(client, requestBody) {
    return promisifyIyzico((callback) => {
        client.checkoutFormInitialize.create(requestBody, callback);
    });
}
async function retrieveCheckoutForm(client, requestBody) {
    return promisifyIyzico((callback) => {
        client.checkoutForm.retrieve(requestBody, callback);
    });
}
function callIyzico(operation, request) {
    return promisifyIyzico((callback) => operation(request, callback));
}
