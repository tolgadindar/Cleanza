# Cleanza Simple Test Accounts

Controlled test accounts for development and QA. All accounts use:

- Password: `CleanzaTest123!`
- `isTestAccount: true`
- `phoneVerified: true`
- `profileCompleted: true`
- `createdFor: "cleanza_simple_test"`

## Accounts

| Role | Email | Phone |
|------|-------|-------|
| Customer | `customer.test@cleanza.com.tr` | `+905550001101` |
| Approved Elektrik provider | `provider.test@cleanza.com.tr` | `+905550001102` |
| Discovery provider (Tadilat) | `discovery.test@cleanza.com.tr` | `+905550001103` |

Real admin for Test Araçları: `tolgaadindaar3535@gmail.com`

## Seed

**CRM / Web Admin:** Test Araçları → **Test Hesaplarını Oluştur / Onar**

**CLI:**

```bash
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccount.json"
node scripts/seed_test_accounts.js
```

**Cloud Functions:**

```bash
cd functions && npm run deploy -- --only functions:seedTestAccounts,functions:verifyTestAccounts,functions:checkTestAccountsHealth,functions:createTestLoginToken
```

## Auto login (admin only)

From Test Araçları, use:

- Müşteri Olarak Test Et
- Normal Usta Olarak Test Et
- Keşif Ustası Olarak Test Et

These call `createTestLoginToken` and sign in with a custom token. To return to admin, sign out and log in with your admin account again.

## Expected flows

1. **customer.test** — Elektrik job in İzmir / Konak / Akıncı
2. **provider.test** — see job, submit offer, update offer before acceptance
3. **discovery.test** — see Tadilat discovery-required jobs in same area
