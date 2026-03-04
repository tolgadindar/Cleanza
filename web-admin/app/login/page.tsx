'use client';

import { useState } from 'react';
import { Button, Card, Form, Input, message } from 'antd';
import { adminSignIn, requireAdmin } from '../../lib/auth';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const onFinish = async (values: { email: string; password: string }) => {
    try {
      setLoading(true);
      await adminSignIn(values.email, values.password);
      const ok = await requireAdmin();
      if (!ok) {
        message.error('Admin yetkisi bulunamadı');
        return;
      }
      message.success('Giriş başarılı');
      router.replace('/dashboard');
    } catch (e: any) {
      message.error(e.message || 'Giriş başarısız');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f8fafc',
        padding: 16,
      }}
    >
      <Card title="CleanzA Admin Girişi" style={{ width: 360 }}>
        <Form layout="vertical" onFinish={onFinish}>
          <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Email girin' }]}>
            <Input autoComplete="email" />
          </Form.Item>
          <Form.Item
            label="Şifre"
            name="password"
            rules={[{ required: true, message: 'Şifre girin' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            Giriş
          </Button>
        </Form>
      </Card>
    </div>
  );
}

