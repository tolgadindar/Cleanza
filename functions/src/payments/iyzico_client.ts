import { readIyzicoConfig, type IyzicoConfig } from './iyzico_config';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Iyzipay = require('iyzipay');

export type IyzicoClient = InstanceType<typeof Iyzipay>;

export function createIyzicoClient(config?: IyzicoConfig): IyzicoClient {
  const resolved = config ?? readIyzicoConfig();
  return new Iyzipay({
    apiKey: resolved.apiKey,
    secretKey: resolved.secretKey,
    uri: resolved.baseUrl,
  });
}

export function promisifyIyzico<T>(
  fn: (callback: (err: unknown, result: T) => void) => void,
): Promise<T> {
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

export async function initializeCheckoutForm(
  client: IyzicoClient,
  requestBody: Record<string, unknown>,
): Promise<any> {
  return promisifyIyzico((callback) => {
    client.checkoutFormInitialize.create(requestBody, callback);
  });
}

export async function retrieveCheckoutForm(
  client: IyzicoClient,
  requestBody: Record<string, unknown>,
): Promise<any> {
  return promisifyIyzico((callback) => {
    client.checkoutForm.retrieve(requestBody, callback);
  });
}

export function callIyzico<T>(
  operation: (request: Record<string, unknown>, callback: (err: unknown, result: T) => void) => void,
  request: Record<string, unknown>,
): Promise<T> {
  return promisifyIyzico((callback) => operation(request, callback));
}
