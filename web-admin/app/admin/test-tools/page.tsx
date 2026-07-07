'use client';

import { useState } from 'react';
import { Alert, Button, Card, List, Space, Tag, Typography, message } from 'antd';
import { httpsCallable } from 'firebase/functions';
import { signInWithEmailAndPassword } from 'firebase/auth';
import AuthGuard from '../../../components/AuthGuard';
import StrictAdminGuard from '../../../components/StrictAdminGuard';
import LayoutShell from '../../../components/LayoutShell';
import { auth, functions } from '../../../lib/firebaseClient';
import {
  TEST_ACCOUNT_EMAILS,
  TEST_ACCOUNT_PASSWORD,
  TEST_CREATED_FOR,
  type SeedAccountResult,
} from '../../../lib/testAccounts';

const { Title, Paragraph, Text } = Typography;

function docStatusLabel(status?: string): string {
  switch (status) {
    case 'ok':
      return 'OK';
    case 'missing':
      return 'Eksik';
    case 'error':
      return 'Hata';
    case 'n/a':
      return 'Gerekli değil';
    default:
      return '—';
  }
}

function autoLoginStatusLabel(status?: string): string {
  if (status === 'ok') return 'Hazır';
  return docStatusLabel(status);
}

function docStatusColor(status?: string): string {
  if (status === 'ok') return 'green';
  if (status === 'missing' || status === 'error') return 'red';
  return 'default';
}

function TestToolsContent() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SeedAccountResult[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runCallable = async (
    name:
      | 'seedSimpleTestAccounts'
      | 'checkSimpleTestAccountsHealth'
      | 'seedTestAccounts'
      | 'verifyTestAccounts'
      | 'checkTestAccountsHealth',
    options?: { clearResults?: boolean; showMessage?: boolean },
  ) => {
    setLoading(true);
    setErrorMessage(null);
    if (options?.clearResults) {
      setResults([]);
    }
    try {
      const callable = httpsCallable(functions, name);
      const response = await callable({});
      const data = response.data as { accounts?: SeedAccountResult[]; count?: number };
      setResults(data.accounts ?? []);
      if (options?.showMessage !== false) {
        const label =
          name === 'verifyTestAccounts' ||
          name === 'checkTestAccountsHealth' ||
          name === 'checkSimpleTestAccountsHealth'
            ? 'kontrol edildi'
            : 'onarıldı';
        message.success(`Test hesapları ${label} (${data.count ?? 0})`);
      }
    } catch (error: any) {
      console.error('SIMPLE_TEST_FAILED', error);
      const detail = error?.message ?? 'Test hesapları işlenemedi';
      setErrorMessage(detail);
      message.error(detail);
    } finally {
      setLoading(false);
    }
  };

  const runSeed = async () => {
    setLoading(true);
    setErrorMessage(null);
    setResults([]);
    try {
      const seedCallable = httpsCallable(functions, 'seedSimpleTestAccounts');
      await seedCallable({});
      const healthCallable = httpsCallable(functions, 'checkSimpleTestAccountsHealth');
      const response = await healthCallable({});
      const data = response.data as { accounts?: SeedAccountResult[]; count?: number };
      setResults(data.accounts ?? []);
      message.success(`Test hesapları onarıldı ve kontrol edildi (${data.count ?? 0})`);
    } catch (error: any) {
      console.error('SIMPLE_TEST_FAILED', error);
      const detail = error?.message ?? 'Test hesapları işlenemedi';
      setErrorMessage(detail);
      message.error(detail);
    } finally {
      setLoading(false);
    }
  };

  const loginAsTest = async (targetEmail: string, label: string) => {
    const confirmed = window.confirm(
      'Test hesabına geçilecek. Admin hesabına dönmek için çıkış yapıp tekrar admin hesabınızla giriş yapın.',
    );
    if (!confirmed) return;

    setLoading(true);
    setErrorMessage(null);
    try {
      await signInWithEmailAndPassword(auth, targetEmail, TEST_ACCOUNT_PASSWORD);
      message.success(`${label} başarılı`);
      window.location.href = '/';
    } catch (error: any) {
      const detail = error?.message ?? 'Test girişi başarısız';
      setErrorMessage(detail);
      message.error(detail);
    } finally {
      setLoading(false);
    }
  };

  const resultByEmail = new Map(results.map((item) => [item.email, item]));
  const displayAccounts = TEST_ACCOUNT_EMAILS.map((email) => ({ email, result: resultByEmail.get(email) }));

  return (
    <>
      <Title level={3}>Test Araçları</Title>
      <Paragraph type="secondary">
        Basit test hesapları yalnızca geliştirme/test ortamı içindir. Tüm hesaplar{' '}
        <Text code>isTestAccount: true</Text>, <Text code>phoneVerified: true</Text>,{' '}
        <Text code>profileCompleted: true</Text> ve <Text code>createdFor: {TEST_CREATED_FOR}</Text>{' '}
        ile işaretlenir.
      </Paragraph>

      {errorMessage ? (
        <Alert type="error" showIcon message="Hata" description={errorMessage} style={{ marginBottom: 16 }} />
      ) : null}

      <Card title="Test Hesapları" style={{ marginBottom: 16 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Button type="primary" loading={loading} onClick={runSeed}>
            Test Hesaplarını Oluştur / Onar
          </Button>
          <Button loading={loading} onClick={() => runCallable('checkSimpleTestAccountsHealth')}>
            Test Hesaplarını Kontrol Et
          </Button>
          <Button loading={loading} onClick={() => loginAsTest(TEST_ACCOUNT_EMAILS[0], 'Müşteri Olarak Test Et')}>
            Müşteri Olarak Test Et
          </Button>
          <Button loading={loading} onClick={() => loginAsTest(TEST_ACCOUNT_EMAILS[1], 'Normal Usta Olarak Test Et')}>
            Normal Usta Olarak Test Et
          </Button>
          <Button loading={loading} onClick={() => loginAsTest(TEST_ACCOUNT_EMAILS[2], 'Keşif Ustası Olarak Test Et')}>
            Keşif Ustası Olarak Test Et
          </Button>
        </Space>

        {results.length > 0 ? (
          <List
            style={{ marginTop: 16 }}
            header={<Text strong>Kontrol Sonuçları</Text>}
            dataSource={displayAccounts}
            renderItem={(item) => {
              const verification = item.result?.verification;
              return (
                <List.Item>
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    <Text strong>{item.email}</Text>
                    {verification ? (
                      <>
                        <Space wrap size={[8, 4]}>
                          <Tag color={docStatusColor(verification.auth)}>Auth: {docStatusLabel(verification.auth)}</Tag>
                          <Tag color={docStatusColor(verification.usersDoc)}>
                            users: {docStatusLabel(verification.usersDoc)}
                          </Tag>
                          <Tag color={docStatusColor(verification.providerDoc)}>
                            providers: {docStatusLabel(verification.providerDoc)}
                          </Tag>
                          <Tag color={docStatusColor(verification.autoLogin ?? verification.loginToken)}>
                            Otomatik giriş:{' '}
                            {autoLoginStatusLabel(verification.autoLogin ?? verification.loginToken)}
                          </Tag>
                        </Space>
                        {verification.authError ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {verification.authError}
                          </Text>
                        ) : null}
                        {verification.usersDocError ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {verification.usersDocError}
                          </Text>
                        ) : null}
                        {verification.providerDocError ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {verification.providerDocError}
                          </Text>
                        ) : null}
                        {verification.autoLoginError || verification.loginTokenError ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {verification.autoLoginError ?? verification.loginTokenError}
                          </Text>
                        ) : null}
                        {item.result?.errorMessage ? (
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {item.result.errorMessage}
                          </Text>
                        ) : null}
                        <Tag color={verification.finalStatus === 'Çalışır' ? 'green' : 'orange'}>
                          Final: {verification.finalStatus}
                        </Tag>
                      </>
                    ) : null}
                  </Space>
                </List.Item>
              );
            }}
          />
        ) : null}

        <Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
          Alternatif: <Text code>node scripts/seed_test_accounts.js</Text> (Firebase Admin SDK)
        </Paragraph>
      </Card>

      <Card title="Test Bilgileri">
        <Paragraph style={{ marginBottom: 8 }}>
          <Text strong>Test şifresi: </Text>
          <Text code>{TEST_ACCOUNT_PASSWORD}</Text>
        </Paragraph>
        <Paragraph style={{ marginBottom: 0 }}>
          Test verileri muhasebe toplamlarına varsayılan olarak dahil edilmez.
        </Paragraph>
      </Card>
    </>
  );
}

export default function AdminTestToolsPage() {
  return (
    <AuthGuard>
      <LayoutShell>
        <StrictAdminGuard>
          <TestToolsContent />
        </StrictAdminGuard>
      </LayoutShell>
    </AuthGuard>
  );
}
