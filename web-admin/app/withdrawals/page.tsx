'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Table, Tag, Button, Modal, Input, message, Card, Statistic, Row, Col, Space } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined, DollarOutlined } from '@ant-design/icons';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { db } from '../../lib/firebaseClient';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, Timestamp } from 'firebase/firestore';
import dayjs from 'dayjs';

interface WithdrawalRequest {
    id: string;
    providerId: string;
    amount: number;
    iban: string;
    status: 'pending' | 'approved' | 'rejected';
    createdAt: Timestamp;
    processedAt?: Timestamp;
    adminNote?: string;
}

export default function WithdrawalsPage() {
    const queryClient = useQueryClient();
    const [selectedRequest, setSelectedRequest] = useState<WithdrawalRequest | null>(null);
    const [adminNote, setAdminNote] = useState('');
    const [actionModal, setActionModal] = useState<'approve' | 'reject' | null>(null);

    // Fetch all withdrawal requests
    const { data: requests, isLoading } = useQuery({
        queryKey: ['withdrawal_requests'],
        queryFn: () => new Promise<WithdrawalRequest[]>((resolve) => {
            const q = query(collection(db, 'withdrawal_requests'), orderBy('createdAt', 'desc'));
            const unsubscribe = onSnapshot(q, (snapshot) => {
                const data = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                } as WithdrawalRequest));
                resolve(data);
            });
            return () => unsubscribe();
        })
    });

    // Stats
    const pendingCount = requests?.filter(r => r.status === 'pending').length || 0;
    const pendingAmount = requests?.filter(r => r.status === 'pending').reduce((sum, r) => sum + r.amount, 0) || 0;
    const approvedCount = requests?.filter(r => r.status === 'approved').length || 0;
    const approvedAmount = requests?.filter(r => r.status === 'approved').reduce((sum, r) => sum + r.amount, 0) || 0;

    // Approve mutation
    const approveMutation = useMutation({
        mutationFn: async ({ id, note }: { id: string; note: string }) => {
            await updateDoc(doc(db, 'withdrawal_requests', id), {
                status: 'approved',
                processedAt: Timestamp.now(),
                adminNote: note || null
            });
        },
        onSuccess: () => {
            message.success('Talep onaylandı');
            queryClient.invalidateQueries({ queryKey: ['withdrawal_requests'] });
            setActionModal(null);
            setSelectedRequest(null);
            setAdminNote('');
        },
        onError: (err) => {
            message.error('Hata: ' + err);
        }
    });

    // Reject mutation
    const rejectMutation = useMutation({
        mutationFn: async ({ id, note }: { id: string; note: string }) => {
            await updateDoc(doc(db, 'withdrawal_requests', id), {
                status: 'rejected',
                processedAt: Timestamp.now(),
                adminNote: note || null
            });
        },
        onSuccess: () => {
            message.success('Talep reddedildi');
            queryClient.invalidateQueries({ queryKey: ['withdrawal_requests'] });
            setActionModal(null);
            setSelectedRequest(null);
            setAdminNote('');
        },
        onError: (err) => {
            message.error('Hata: ' + err);
        }
    });

    const columns = [
        {
            title: 'Tarih',
            dataIndex: 'createdAt',
            key: 'createdAt',
            render: (val: Timestamp) => val ? dayjs(val.toDate()).format('DD.MM.YYYY HH:mm') : '-'
        },
        {
            title: 'Usta ID',
            dataIndex: 'providerId',
            key: 'providerId',
            render: (val: string) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{val.slice(0, 8)}...</span>
        },
        {
            title: 'IBAN',
            dataIndex: 'iban',
            key: 'iban',
            render: (val: string) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{val}</span>
        },
        {
            title: 'Tutar',
            dataIndex: 'amount',
            key: 'amount',
            render: (val: number) => <span style={{ fontWeight: 'bold', color: '#52c41a' }}>₺{val.toFixed(2)}</span>
        },
        {
            title: 'Durum',
            dataIndex: 'status',
            key: 'status',
            render: (status: string) => {
                if (status === 'approved') return <Tag icon={<CheckCircleOutlined />} color="success">Onaylandı</Tag>;
                if (status === 'rejected') return <Tag icon={<CloseCircleOutlined />} color="error">Reddedildi</Tag>;
                return <Tag icon={<ClockCircleOutlined />} color="warning">Bekliyor</Tag>;
            }
        },
        {
            title: 'İşlem Tarihi',
            dataIndex: 'processedAt',
            key: 'processedAt',
            render: (val: Timestamp) => val ? dayjs(val.toDate()).format('DD.MM.YYYY HH:mm') : '-'
        },
        {
            title: 'İşlem',
            key: 'action',
            render: (_: any, record: WithdrawalRequest) => {
                if (record.status !== 'pending') return null;
                return (
                    <Space>
                        <Button
                            type="primary"
                            size="small"
                            icon={<CheckCircleOutlined />}
                            onClick={() => {
                                setSelectedRequest(record);
                                setActionModal('approve');
                            }}
                        >
                            Onayla
                        </Button>
                        <Button
                            danger
                            size="small"
                            icon={<CloseCircleOutlined />}
                            onClick={() => {
                                setSelectedRequest(record);
                                setActionModal('reject');
                            }}
                        >
                            Reddet
                        </Button>
                    </Space>
                );
            }
        }
    ];

    const handleConfirmAction = () => {
        if (!selectedRequest) return;

        if (actionModal === 'approve') {
            approveMutation.mutate({ id: selectedRequest.id, note: adminNote });
        } else if (actionModal === 'reject') {
            rejectMutation.mutate({ id: selectedRequest.id, note: adminNote });
        }
    };

    return (
        <AuthGuard>
            <LayoutShell>
                <div style={{ padding: 24 }}>
                    <h1 style={{ marginBottom: 24 }}>Para Çekim Talepleri</h1>

                    {/* Stats */}
                    <Row gutter={16} style={{ marginBottom: 24 }}>
                        <Col span={6}>
                            <Card>
                                <Statistic
                                    title="Bekleyen Talep"
                                    value={pendingCount}
                                    prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />}
                                />
                            </Card>
                        </Col>
                        <Col span={6}>
                            <Card>
                                <Statistic
                                    title="Bekleyen Toplam"
                                    value={pendingAmount}
                                    precision={2}
                                    prefix={<DollarOutlined style={{ color: '#faad14' }} />}
                                    suffix="₺"
                                />
                            </Card>
                        </Col>
                        <Col span={6}>
                            <Card>
                                <Statistic
                                    title="Onaylanan Talep"
                                    value={approvedCount}
                                    prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                                />
                            </Card>
                        </Col>
                        <Col span={6}>
                            <Card>
                                <Statistic
                                    title="Onaylanan Toplam"
                                    value={approvedAmount}
                                    precision={2}
                                    prefix={<DollarOutlined style={{ color: '#52c41a' }} />}
                                    suffix="₺"
                                />
                            </Card>
                        </Col>
                    </Row>

                    {/* Table */}
                    <Card>
                        <Table
                            columns={columns}
                            dataSource={requests}
                            rowKey="id"
                            loading={isLoading}
                            pagination={{ pageSize: 20 }}
                        />
                    </Card>

                    {/* Action Modal */}
                    <Modal
                        title={actionModal === 'approve' ? 'Talebi Onayla' : 'Talebi Reddet'}
                        open={!!actionModal}
                        onCancel={() => {
                            setActionModal(null);
                            setSelectedRequest(null);
                            setAdminNote('');
                        }}
                        onOk={handleConfirmAction}
                        okText={actionModal === 'approve' ? 'Onayla' : 'Reddet'}
                        okButtonProps={{
                            danger: actionModal === 'reject',
                            loading: approveMutation.isPending || rejectMutation.isPending
                        }}
                    >
                        {selectedRequest && (
                            <div style={{ marginBottom: 16 }}>
                                <p><strong>Tutar:</strong> ₺{selectedRequest.amount.toFixed(2)}</p>
                                <p><strong>IBAN:</strong> {selectedRequest.iban}</p>
                                <p><strong>Usta ID:</strong> {selectedRequest.providerId}</p>
                            </div>
                        )}
                        <Input.TextArea
                            placeholder="Admin notu (opsiyonel)"
                            value={adminNote}
                            onChange={(e) => setAdminNote(e.target.value)}
                            rows={3}
                        />
                        {actionModal === 'approve' && (
                            <p style={{ marginTop: 12, color: '#52c41a' }}>
                                ⚠️ Onayladığınızda ustanın bakiyesinden bu tutar düşülecek ve IBAN'a ödeme yapılması gerekecek.
                            </p>
                        )}
                    </Modal>
                </div>
            </LayoutShell>
        </AuthGuard>
    );
}
