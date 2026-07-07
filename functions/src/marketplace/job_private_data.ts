const PRIVATE_FIELD_KEYS = new Set([
  'fullAddress',
  'addressLine',
  'privateLocation',
  'privateAddress',
  'street',
  'buildingNo',
  'buildingNumber',
  'apartment',
  'floor',
  'doorNo',
  'doorNumber',
  'customerPhone',
  'phone',
  'coordinates',
  'addressNote',
  'customerContact',
]);

const PUBLIC_SENSITIVE_FIELD_KEYS = new Set([
  'fullAddress',
  'addressLine',
  'privateLocation',
  'privateAddress',
  'customerPhone',
  'coordinates',
  'addressNote',
]);

export function extractPrivateCustomerData(
  payload: Record<string, unknown>,
  customerId: string,
): Record<string, unknown> {
  const privateData: Record<string, unknown> = {
    customerId,
    userId: customerId,
    updatedAt: payload.updatedAt,
  };

  for (const key of PRIVATE_FIELD_KEYS) {
    if (!(key in payload)) continue;
    const value = payload[key];
    if (value == null) continue;
    if (typeof value === 'string' && value.trim().length === 0) continue;
    privateData[key] = value;
    delete payload[key];
  }

  return privateData;
}

export function stripPublicSensitiveFields(payload: Record<string, unknown>): void {
  for (const key of PUBLIC_SENSITIVE_FIELD_KEYS) {
    delete payload[key];
  }
  payload.hasPrivateCustomerData = true;
}

export function buildPublicLocationText(input: {
  city: string;
  district: string;
  neighborhood?: string;
}): string {
  const parts = [input.neighborhood, input.district, input.city]
    .map((part) => String(part ?? '').trim())
    .filter((part) => part.length > 0 && part !== 'Belirtilmedi');
  if (parts.length > 0) return parts.join(', ');
  return `${input.district}, ${input.city}`;
}
