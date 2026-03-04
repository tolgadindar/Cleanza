'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchChats, fetchMessagesByChat, fetchUsers } from '../../lib/firestore';
import type { ChatDto, MessageDto, UserDto, SupportMetricsDto } from '../../lib/types';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { Badge, Button, Card, Modal, Space, Table, Tag, Typography, List, Statistic, Row, Col } from 'antd';

const SUPPORT_UID = 'nUSkdnHnLuPIsfA0AiL0pB0RVgC2';
const SLA_FIRST_TARGET = 30; // minutes
const SLA_DURATION_TARGET = 120; // minutes

export default function SupportPage() {
  const { data: chats = [], isLoading } = useQuery({ queryKey: ['chats'], queryFn: fetchChats });
  const { data: users = [], isLoading: loadingUsers } = useQuery({ queryKey: ['users'], queryFn: fetchUsers });
  const [selected, setSelected] = useState<ChatDto | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [isLoadingMessages, setLoadingMessages] = useState(false);
  const [slaByChat, setSlaByChat] = useState<
    Record<
      string,
      {
        firstResponseMins?: number;
        durationMins?: number;
      }
    >
  >({});
  const [metrics, setMetrics] = useState<SupportMetricsDto>({
    totalChats: 0,
    totalMessages: 0,
  });
  const [messagesByChat, setMessagesByChat] = useState<Record<string, MessageDto[]>>({});

  const userMap = useMemo(() => {
    const m = new Map<string, UserDto>();
    users.forEach((u) => m.set(u.id, u));
    return m;
  }, [users]);

  const loadMessages = async (chat: ChatDto) => {
    setLoadingMessages(true);
    try {
      const data = await fetchMessagesByChat(chat.id);
      setMessages(data);
      setMessagesByChat((prev) => {
        const next = { ...prev, [chat.id]: data };
        recomputeMetrics(chats, next);
        return next;
      });
      if (data.length) {
        const firstMsg = data[0];
        const lastMsg = data[data.length - 1];
        const firstUser = data.find((m) => m.senderId && m.senderId !== SUPPORT_UID);
        const firstSupport = data.find((m) => m.senderId === SUPPORT_UID);
        let firstResponseMins: number | undefined;
        if (firstUser?.timestamp && firstSupport?.timestamp) {
          const diff = firstSupport.timestamp.getTime() - firstUser.timestamp.getTime();
          if (diff >= 0) firstResponseMins = Math.round(diff / 60000);
        }
        const durationMins =
          firstMsg?.timestamp && lastMsg?.timestamp
            ? Math.max(0, Math.round((lastMsg.timestamp.getTime() - firstMsg.timestamp.getTime()) / 60000))
            : undefined;
        setSlaByChat((prev) => ({
          ...prev,
          [chat.id]: {
            firstResponseMins,
            durationMins,
          },
        }));
      }
    } finally {
      setLoadingMessages(false);
    }
  };

  // Global metrics per load
  const recomputeMetrics = (chatsInput: ChatDto[], messagesMap: Record<string, MessageDto[]>) => {
    const firstResponses: number[] = [];
    const durations: number[] = [];
    let unreadIncoming = 0;
    let outOfSlaFirst = 0;
    let outOfSlaDuration = 0;
    let totalMessages = 0;

    chatsInput.forEach((chat) => {
      const msgs = messagesMap[chat.id] || [];
      if (!msgs.length) return;
      totalMessages += msgs.length;
      const firstUser = msgs.find((m) => m.senderId && m.senderId !== SUPPORT_UID);
      const firstSupport = msgs.find((m) => m.senderId === SUPPORT_UID);
      if (firstUser?.timestamp && firstSupport?.timestamp) {
        const diff = firstSupport.timestamp.getTime() - firstUser.timestamp.getTime();
        if (diff >= 0) firstResponses.push(Math.round(diff / 60000));
        if (diff >= 0 && Math.round(diff / 60000) > SLA_FIRST_TARGET) outOfSlaFirst += 1;
      }
      const firstMsg = msgs[0];
      const lastMsg = msgs[msgs.length - 1];
      if (firstMsg?.timestamp && lastMsg?.timestamp) {
        const dur = Math.max(0, Math.round((lastMsg.timestamp.getTime() - firstMsg.timestamp.getTime()) / 60000));
        durations.push(dur);
        if (dur > SLA_DURATION_TARGET) outOfSlaDuration += 1;
      }
      unreadIncoming += msgs.filter((m) => m.senderId !== SUPPORT_UID && m.isRead === false).length;
    });

    const percentile = (arr: number[], p: number) => {
      if (!arr.length) return undefined;
      const sorted = [...arr].sort((a, b) => a - b);
      const idx = (p / 100) * (sorted.length - 1);
      const lo = Math.floor(idx);
      const hi = Math.ceil(idx);
      if (lo === hi) return sorted[lo];
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
    };
    const median = (arr: number[]) => percentile(arr, 50);

    setMetrics({
      totalChats: chatsInput.length,
      totalMessages,
      medianFirstResponseMins: median(firstResponses),
      medianDurationMins: median(durations),
      p90FirstResponseMins: percentile(firstResponses, 90),
      p90DurationMins: percentile(durations, 90),
      unreadIncoming,
      outOfSlaFirst,
      outOfSlaDuration,
    });
  };

  const columns = [
    { title: 'Chat ID', dataIndex: 'id', width: 200 },
    {
      title: 'Katılımcılar',
      dataIndex: 'participants',
      render: (ps: string[]) => (
        <Space size={4} wrap>
          {ps?.map((p) => (
            <Tag key={p} color={p === SUPPORT_UID ? 'green' : 'blue'}>
              {userMap.get(p)?.displayName || p}
            </Tag>
          )) || '—'}
        </Space>
      ),
    },
    {
      title: 'Son Mesaj',
      dataIndex: 'lastMessage',
      ellipsis: true,
      render: (t: string) => t || '—',
    },
    {
      title: 'Son Zaman',
      dataIndex: 'lastMessageTime',
      render: (d: Date) => (d ? d.toLocaleString('tr-TR') : '—'),
    },
    {
      title: 'İlk Yanıt (dk)',
      render: (_: any, r: ChatDto) => {
        const v = slaByChat[r.id]?.firstResponseMins;
        if (v == null) return '—';
        return <Tag color={v > SLA_FIRST_TARGET ? 'red' : 'green'}>{v}</Tag>;
      },
    },
    {
      title: 'Süre (dk)',
      render: (_: any, r: ChatDto) => {
        const v = slaByChat[r.id]?.durationMins;
        if (v == null) return '—';
        return <Tag color={v > SLA_DURATION_TARGET ? 'red' : 'green'}>{v}</Tag>;
      },
    },
    {
      title: 'Okunmamış (gelen)',
      render: (_: any, r: ChatDto) => {
        const count =
          messagesByChat[r.id]?.filter((m) => m.senderId !== SUPPORT_UID && m.isRead === false).length ?? 0;
        return count || '—';
      },
    },
    {
      title: 'İşlem',
      render: (_: any, record: ChatDto) => (
        <Button
          size="small"
          onClick={() => {
            setSelected(record);
            loadMessages(record);
          }}
        >
          Görüntüle
        </Button>
      ),
    },
  ];

  return (
    <AuthGuard>
      <LayoutShell>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                Destek & Chat SLA
              </Typography.Title>
              <Typography.Text type="secondary">
                Sohbetler, katılımcılar ve son mesaj zamanları. Detay için satıra tıklayın.
              </Typography.Text>
            </div>
            <Badge status="processing" text={`Toplam chat: ${chats.length}`} />
          </div>

          <Card>
            <Row gutter={12} style={{ marginBottom: 12 }}>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="Toplam chat" value={metrics.totalChats} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="Toplam mesaj" value={metrics.totalMessages} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Medyan ilk yanıt"
                    value={metrics.medianFirstResponseMins != null ? `${metrics.medianFirstResponseMins} dk` : '—'}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="Medyan süre"
                    value={metrics.medianDurationMins != null ? `${metrics.medianDurationMins} dk` : '—'}
                  />
                </Card>
              </Col>
            </Row>
            <Row gutter={12} style={{ marginBottom: 12 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="P90 ilk yanıt"
                    value={metrics.p90FirstResponseMins != null ? `${metrics.p90FirstResponseMins} dk` : '—'}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="P90 süre"
                    value={metrics.p90DurationMins != null ? `${metrics.p90DurationMins} dk` : '—'}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="Okunmamış (gelen)" value={metrics.unreadIncoming ?? 0} />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="SLA dışı ilk yanıt" value={metrics.outOfSlaFirst ?? 0} />
                </Card>
              </Col>
            </Row>
            <Row gutter={12} style={{ marginBottom: 12 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="SLA dışı süre" value={metrics.outOfSlaDuration ?? 0} />
                </Card>
              </Col>
            </Row>
            <Table<ChatDto>
              loading={isLoading || loadingUsers}
              rowKey="id"
              dataSource={chats}
              columns={columns}
              pagination={{ pageSize: 10 }}
              onRow={(record) => ({
                onClick: () => {
                  setSelected(record);
                  loadMessages(record);
                },
              })}
            />
          </Card>
        </Space>

        <Modal
          title={`Chat ${selected?.id || ''}`}
          open={!!selected}
          onCancel={() => setSelected(null)}
          footer={null}
          width={720}
        >
          {selected && (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Row gutter={12}>
                <Col span={12}>
                  <Card size="small">
                    <Statistic
                      title="İlk yanıt"
                      value={
                        slaByChat[selected.id]?.firstResponseMins != null
                          ? `${slaByChat[selected.id]?.firstResponseMins} dk`
                          : '—'
                      }
                    />
                  </Card>
                </Col>
                <Col span={12}>
                  <Card size="small">
                    <Statistic
                      title="Sohbet süresi"
                      value={
                        slaByChat[selected.id]?.durationMins != null
                          ? `${slaByChat[selected.id]?.durationMins} dk`
                          : '—'
                      }
                    />
                  </Card>
                </Col>
              </Row>

              <List<MessageDto>
                loading={isLoadingMessages}
                dataSource={[...messages].reverse()} // show latest on top
                renderItem={(m) => (
                  <List.Item>
                    <List.Item.Meta
                      title={
                        <Space>
                          <Tag color={m.senderId === SUPPORT_UID ? 'green' : 'blue'}>
                            {userMap.get(m.senderId || '')?.displayName || m.senderId || '—'}
                          </Tag>
                          <Typography.Text type="secondary">
                            {m.timestamp ? m.timestamp.toLocaleString('tr-TR') : '—'}
                          </Typography.Text>
                        </Space>
                      }
                      description={m.text || '—'}
                    />
                  </List.Item>
                )}
              />
            </Space>
          )}
        </Modal>
      </LayoutShell>
    </AuthGuard>
  );
}
