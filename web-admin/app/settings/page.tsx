'use client';

import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, Form, InputNumber, Button, Switch, Divider, message, Spin, Space, Typography, Input } from 'antd';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { fetchSystemSettings, updateSystemSettings } from '../../lib/firestore';


export default function SettingsPage() {
    const queryClient = useQueryClient();
    const [form] = Form.useForm();

    const { data, isLoading } = useQuery({
        queryKey: ['system_settings'],
        queryFn: fetchSystemSettings
    });

    const mutation = useMutation({
        mutationFn: updateSystemSettings,
        onSuccess: () => {
            message.success('Ayarlar güncellendi');
            queryClient.invalidateQueries({ queryKey: ['system_settings'] });
        },
        onError: (err) => {
            message.error('Hata: ' + err);
        }
    });

    useEffect(() => {
        if (data) {
            // Transform locationRates (Map) to List for Form
            const locationRatesList = data.locationRates
                ? Object.entries(data.locationRates).map(([city, rate]) => ({ city, rate }))
                : [{ city: 'default', rate: 18 }];

            form.setFieldsValue({
                commissionRate: data.commissionRate ?? 10,
                minWithdrawLimit: data.minWithdrawLimit ?? 100,
                maintenanceMode: data.maintenanceMode ?? false,
                commissionRanges: data.commissionRanges || [],
                locationRatesList,
            });
        }
    }, [data, form]);

    const onFinish = (values: any) => {
        // Transform List back to Map
        const locationRates: Record<string, number> = {};
        if (values.locationRatesList) {
            values.locationRatesList.forEach((item: any) => {
                if (item.city && item.rate !== undefined) {
                    locationRates[item.city] = item.rate;
                }
            });
        }

        const payload = {
            ...values,
            locationRates,
        };
        delete payload.locationRatesList; // Remove temporary list field

        mutation.mutate(payload);
    };

    if (isLoading) {
        return (
            <AuthGuard>
                <LayoutShell>
                    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 50 }}>
                        <Spin size="large" />
                    </div>
                </LayoutShell>
            </AuthGuard>
        );
    }

    return (
        <AuthGuard>
            <LayoutShell>
                <div style={{ maxWidth: 800, margin: '0 auto' }}>
                    <h1 style={{ fontSize: 24, fontWeight: 'bold', marginBottom: 24 }}>Sistem Ayarları</h1>

                    <Card title="Finansal Ayarlar" bordered={false} style={{ marginBottom: 24 }}>
                        <Form
                            form={form}
                            layout="vertical"
                            onFinish={onFinish}
                        >
                            <Divider orientation="left">Dinamik Komisyon Kuralları</Divider>
                            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
                                İş fiyatına göre değişen sabit ücretler ve isteğe bağlı ek yüzde tanımlayın.
                                <br />
                                Örn: 0-5000 TL arası -&gt; 300 TL Sabit Ücret
                            </Typography.Text>

                            <Form.List name="commissionRanges">
                                {(fields, { add, remove }) => (
                                    <>
                                        {fields.map(({ key, name, ...restField }) => (
                                            <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'min']}
                                                    rules={[{ required: true, message: 'Min' }]}
                                                >
                                                    <InputNumber placeholder="Min (TL)" />
                                                </Form.Item>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'max']}
                                                    rules={[{ required: true, message: 'Max' }]}
                                                >
                                                    <InputNumber placeholder="Max (TL)" />
                                                </Form.Item>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'fee']}
                                                    rules={[{ required: true, message: 'Sabit' }]}
                                                >
                                                    <InputNumber placeholder="Sabit Ücret (TL)" />
                                                </Form.Item>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'percent']}
                                                >
                                                    <InputNumber placeholder="% (Opsiyonel)" />
                                                </Form.Item>
                                                <MinusCircleOutlined onClick={() => remove(name)} />
                                            </Space>
                                        ))}
                                        <Form.Item>
                                            <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                                                Fiyat Aralığı Ekle
                                            </Button>
                                        </Form.Item>
                                    </>
                                )}
                            </Form.List>

                            <Divider orientation="left">Lokasyon Bazlı KDV/Oran</Divider>
                            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
                                Şehirlere göre KDV oranlarını belirleyin. "default" anahtarı varsayılan değerdir.
                            </Typography.Text>

                            <Form.List name="locationRatesList">
                                {(fields, { add, remove }) => (
                                    <>
                                        {fields.map(({ key, name, ...restField }) => (
                                            <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'city']}
                                                    rules={[{ required: true, message: 'Şehir' }]}
                                                >
                                                    <Input placeholder="Şehir (örn: İstanbul)" />
                                                </Form.Item>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'rate']}
                                                    rules={[{ required: true, message: 'Oran' }]}
                                                >
                                                    <InputNumber placeholder="KDV %" />
                                                </Form.Item>
                                                <MinusCircleOutlined onClick={() => remove(name)} />
                                            </Space>
                                        ))}
                                        <Form.Item>
                                            <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                                                Şehir/Oran Ekle
                                            </Button>
                                        </Form.Item>
                                    </>
                                )}
                            </Form.List>

                            <Form.Item
                                label="Minimum Para Çekme Limiti (TRY)"
                                name="minWithdrawLimit"
                                help="Ustaların para çekme talebi oluşturabileceği en düşük tutar."
                                rules={[{ required: true, type: 'number', min: 0 }]}
                            >
                                <InputNumber style={{ width: '100%' }} prefix="₺" />
                            </Form.Item>

                            <Divider />

                            <Form.Item
                                label="Bakım Modu"
                                name="maintenanceMode"
                                valuePropName="checked"
                                help="Aktif edildiğinde mobil uygulama bakım ekranına düşer."
                            >
                                <Switch />
                            </Form.Item>

                            <Form.Item>
                                <Button type="primary" htmlType="submit" loading={mutation.isPending} size="large">
                                    Ayarları Kaydet
                                </Button>
                            </Form.Item>
                        </Form>
                    </Card>
                </div>
            </LayoutShell>
        </AuthGuard>
    );
}
