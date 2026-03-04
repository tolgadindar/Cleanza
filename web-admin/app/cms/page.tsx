'use client';

import { useState, useMemo } from 'react';
import { Button, Card, Form, Input, InputNumber, List, Space, Tag, Typography, message, Switch, Tabs, Select } from 'antd';
import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchServiceTypes, upsertServiceType, fetchLegalDocs, upsertLegalDoc, fetchProviderQuestions, upsertProviderQuestion, deleteProviderQuestion } from '../../lib/firestore';
import type { ServiceTypeDto, LegalDocDto, ProviderQuestionDto } from '../../lib/types';

type LayerForm = {
  name: string;
  details: string;
};

const { Title, Text } = Typography;

export default function CmsPage() {
  const queryClient = useQueryClient();
  const { data: services, isLoading } = useQuery({ queryKey: ['serviceTypes'], queryFn: fetchServiceTypes });
  const { data: legalDocs = [], isLoading: legalLoading } = useQuery({ queryKey: ['legalDocs'], queryFn: fetchLegalDocs });

  const [form] = Form.useForm();
  const [layers, setLayers] = useState<LayerForm[]>([]);
  const [legalForm] = Form.useForm<LegalDocDto>();

  const mutation = useMutation({
    mutationFn: (payload: ServiceTypeDto) => upsertServiceType(payload),
    onSuccess: () => {
      message.success('Kaydedildi');
      queryClient.invalidateQueries({ queryKey: ['serviceTypes'] });
      form.resetFields();
      setLayers([]);
    },
    onError: (err: any) => message.error(err?.message || 'Kaydedilemedi'),
  });

  const handleAddLayer = (layer: LayerForm) => {
    setLayers((prev) => [...prev, layer]);
  };

  const handleSave = (values: any) => {
    // Validation removed to allow simpler categories
    // if (!layers.length) {
    //   message.error('En az bir iş türü ekleyin (Arıza/Onarım/Montaj...)');
    //   return;
    // }
    const payload: ServiceTypeDto = {
      id: values.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`),
      name: values.name,
      active: values.active ?? true,
      unitPrice: values.unitPrice,
      extraPerRoom: values.extraPerRoom,
      layers: layers.map((l) => ({
        name: l.name,
        details: l.details
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
      })),
      updatedAt: new Date(),
    };
    mutation.mutate(payload);
  };

  const legalMutation = useMutation({
    mutationFn: (payload: LegalDocDto) => upsertLegalDoc(payload),
    onSuccess: () => {
      message.success('Kaydedildi');
      queryClient.invalidateQueries({ queryKey: ['legalDocs'] });
      legalForm.resetFields();
    },
    onError: (err: any) => message.error(err?.message || 'Kaydedilemedi'),
  });

  // --- Provider Questions Logic ---
  const { data: questions = [], isLoading: questionsLoading } = useQuery({ queryKey: ['providerQuestions'], queryFn: fetchProviderQuestions });
  const [questionForm] = Form.useForm<ProviderQuestionDto>();

  const questionMutation = useMutation({
    mutationFn: (payload: ProviderQuestionDto) => upsertProviderQuestion(payload),
    onSuccess: () => {
      message.success('Soru kaydedildi');
      queryClient.invalidateQueries({ queryKey: ['providerQuestions'] });
      questionForm.resetFields();
    },
    onError: () => message.error('Soru kaydedilemedi'),
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: (id: string) => deleteProviderQuestion(id),
    onSuccess: () => {
      message.success('Soru silindi');
      queryClient.invalidateQueries({ queryKey: ['providerQuestions'] });
    },
  });

  const handleToggleQuestionActive = (q: ProviderQuestionDto) => {
    questionMutation.mutate({ ...q, active: !q.active });
  };

  const serviceList = useMemo(() => services || [], [services]);

  return (
    <AuthGuard>
      <LayoutShell>
        <Tabs
          defaultActiveKey="services"
          items={[
            {
              key: 'services',
              label: 'Hizmet Türleri',
              children: (
                <>
                  <Title level={4}>Hizmet Türleri Yönetimi</Title>
                  <Text type="secondary">
                    Kategorileri ve alt iş türlerini uygulamaya buradan ekleyin/güncelleyin. Admin istediği kategoriyi ekleyebilir.
                  </Text>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 16, marginTop: 20 }}>
                    <Card title="Yeni Hizmet / Kategori" bodyStyle={{ padding: 16 }} style={{ width: '100%' }}>
                      <Form layout="vertical" form={form} onFinish={handleSave}>
                        <Form.Item name="name" label="Kategori adı" rules={[{ required: true, message: 'Kategori adı girin' }]}>
                          <Input placeholder="Örn: Su Tesisatı" />
                        </Form.Item>
                        <Form.Item name="unitPrice" label="Birim fiyat (TL/m²) - Opsiyonel">
                          <InputNumber min={0} style={{ width: '100%' }} placeholder="Opsiyonel" />
                        </Form.Item>
                        <Form.Item
                          name="extraPerRoom"
                          label="Oda başı ek maliyet (TL) - Opsiyonel"
                        >
                          <InputNumber min={0} style={{ width: '100%' }} placeholder="Opsiyonel" />
                        </Form.Item>
                        <Form.Item name="active" label="Aktif mi?" valuePropName="checked" initialValue>
                          <Switch />
                        </Form.Item>
                        <Form.Item label="İş türü + detay ekle">
                          <LayerInput onAdd={handleAddLayer} />
                        </Form.Item>
                        <div style={{ marginBottom: 12, maxHeight: 200, overflowY: 'auto' }}>
                          {layers.map((l, idx) => (
                            <Card key={idx} size="small" style={{ marginBottom: 8 }}>
                              <Text strong>{l.name}</Text>
                              <div style={{ marginTop: 6, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                {l.details
                                  .split(',')
                                  .map((d) => d.trim())
                                  .filter(Boolean)
                                  .map((d) => (
                                    <Tag key={d}>{d}</Tag>
                                  ))}
                              </div>
                            </Card>
                          ))}
                          {!layers.length && <Text type="secondary">Henüz iş türü eklenmedi.</Text>}
                        </div>
                        <Button type="primary" htmlType="submit" block loading={mutation.isPending} onClick={() => form.submit()}>
                          Kaydet
                        </Button>
                      </Form>
                    </Card>

                    <Card
                      title="Mevcut Kategoriler"
                      bodyStyle={{ padding: 12 }}
                      style={{ width: '100%' }}
                      loading={isLoading}
                    >
                      <List
                        grid={{ gutter: 12, column: 2 }}
                        dataSource={serviceList}
                        locale={{ emptyText: 'Henüz kategori eklenmemiş' }}
                        renderItem={(item) => (
                          <List.Item>
                            <Card size="small" style={{ borderRadius: 10, minHeight: 180 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text strong>{item.name}</Text>
                                <Tag color={item.active ? 'green' : 'red'}>{item.active ? 'Aktif' : 'Pasif'}</Tag>
                              </div>
                              <div style={{ marginTop: 6, marginBottom: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <Tag color="geekblue">Birim: ₺{item.unitPrice ?? '—'}/m²</Tag>
                                <Tag color="orange">Oda ek: ₺{item.extraPerRoom ?? '—'}</Tag>
                              </div>
                              {item.layers?.map((layer) => (
                                <div key={layer.name} style={{ marginTop: 6 }}>
                                  <Text>{layer.name}</Text>
                                  <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                    {layer.details?.map((d) => (
                                      <Tag key={d}>{d}</Tag>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </Card>
                          </List.Item>
                        )}
                      />
                    </Card>
                  </div>
                </>
              ),
            },
            {
              key: 'legal',
              label: 'Sözleşmeler & SSS',
              children: (
                <Space align="start" style={{ marginTop: 20 }} size="large">
                  <Card title="Yeni Belge" style={{ width: 440 }}>
                    <Form layout="vertical" form={legalForm} onFinish={(vals) => legalMutation.mutate(vals as LegalDocDto)}>
                      <Form.Item name="title" label="Başlık" rules={[{ required: true, message: 'Başlık girin' }]}>
                        <Input />
                      </Form.Item>
                      <Form.Item
                        name="category"
                        label="Kategori"
                        rules={[{ required: true, message: 'Kategori seçin' }]}
                      >
                        <Select
                          options={[
                            { value: 'contract', label: 'Sözleşme' },
                            { value: 'kvkk', label: 'KVKK' },
                            { value: 'mesafeli', label: 'Mesafeli Hizmet' },
                            { value: 'faq', label: 'SSS' },
                          ]}
                        />
                      </Form.Item>
                      <Form.Item name="content" label="İçerik" rules={[{ required: true, message: 'İçerik girin' }]}>
                        <Input.TextArea rows={10} />
                      </Form.Item>
                      <Form.Item name="active" label="Aktif mi?" valuePropName="checked" initialValue>
                        <Switch />
                      </Form.Item>
                      <Button type="primary" htmlType="submit" block loading={legalMutation.isPending} onClick={() => legalForm.submit()}>
                        Kaydet
                      </Button>
                    </Form>
                  </Card>

                  <Card title="Mevcut Belgeler" style={{ minWidth: 460, maxWidth: 520 }} loading={legalLoading}>
                    <List
                      dataSource={legalDocs}
                      renderItem={(item) => (
                        <List.Item>
                          <div style={{ width: '100%' }}>
                            <Text strong>{item.title}</Text>
                            <div style={{ marginTop: 6, marginBottom: 6 }}>
                              <Tag color="purple">{item.category}</Tag>
                              <Tag color={item.active ? 'green' : 'red'}>{item.active ? 'Aktif' : 'Pasif'}</Tag>
                            </div>
                            <Text type="secondary" style={{ display: 'block' }}>
                              {item.content?.slice(0, 120) || '—'}...
                            </Text>
                          </div>
                        </List.Item>
                      )}
                    />
                  </Card>
                </Space>
              ),
            },
            {
              key: 'questions',
              label: 'Usta Soruları',
              children: (
                <Space align="start" style={{ marginTop: 20 }} size="large">
                  <Card title="Yeni Soru Ekle" style={{ width: 400 }}>
                    <Form layout="vertical" form={questionForm} onFinish={(vals) => questionMutation.mutate(vals)}>
                      <Form.Item name="question" label="Soru Metni" rules={[{ required: true, message: 'Soru girin' }]}>
                        <Input.TextArea placeholder="Örn: Ehliyetiniz var mı?" rows={2} />
                      </Form.Item>
                      <Form.Item name="order" label="Sıra No (Öncelik)" initialValue={0}>
                        <InputNumber style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item name="active" label="Aktif mi?" valuePropName="checked" initialValue>
                        <Switch />
                      </Form.Item>
                      <Button type="primary" htmlType="submit" block loading={questionMutation.isPending}>
                        Ekle
                      </Button>
                    </Form>
                  </Card>

                  <Card title="Tanımlı Sorular" style={{ width: 600 }} loading={questionsLoading}>
                    <List
                      dataSource={questions}
                      renderItem={(item) => (
                        <List.Item
                          actions={[
                            <Switch
                              key="toggle"
                              checked={item.active}
                              onChange={() => handleToggleQuestionActive(item)}
                              size="small"
                            />,
                            <Button
                              key="del"
                              danger
                              size="small"
                              type="text"
                              onClick={() => {
                                if (confirm('Bu soruyu silmek istiyor musunuz?')) {
                                  deleteQuestionMutation.mutate(item.id);
                                }
                              }}
                            >
                              Sil
                            </Button>,
                          ]}
                        >
                          <List.Item.Meta
                            avatar={<Tag color="blue">#{item.order}</Tag>}
                            title={
                              <Text delete={!item.active} type={!item.active ? 'secondary' : undefined}>
                                {item.question}
                              </Text>
                            }
                            description={item.active ? <Tag color="green">Aktif</Tag> : <Tag>Pasif</Tag>}
                          />
                        </List.Item>
                      )}
                    />
                  </Card>
                </Space>
              ),
            },

            {
              key: 'discovery',
              label: 'Keşif Formları (JSON)',
              children: <DiscoveryEditor />,
            },
          ]}
        />
      </LayoutShell>
    </AuthGuard>
  );
}

// --- DISCOVERY FORM EDITOR ---
import { upsertDiscoveryForm, fetchDiscoveryForm } from '../../lib/firestore';

// Mock Data Templates (Copy from Mobile App)
const MOCK_TEMPLATES: Record<string, any> = {
  plumbing: {
    "id": "plumbing_discovery",
    "title": "Su Tesisatı Keşif Formu",
    "version": 1,
    "steps": [
      {
        "id": "step_main_type",
        "title": "Sorun Türü",
        "questions": [{ "id": "q_main_type", "label": "Ne tür bir hizmete ihtiyacınız var?", "type": "singleChoice", "is_required": true, "options": [{ "id": "ariza", "label": "Arıza" }, { "id": "onarim", "label": "Onarım" }, { "id": "montaj", "label": "Montaj" }] }]
      }
      // ... (Shortened for brevity, use full JSON in real implementation if needed)
    ]
  },
  cleaning: {
    "id": "cleaning_discovery",
    "title": "Ev Temizliği Formu",
    "version": 1,
    "steps": [
      {
        "id": "step_clean_type",
        "title": "Temizlik Detayları",
        "questions": [
          { "id": "q_home_size", "label": "Evin büyüklüğü nedir?", "type": "singleChoice", "is_required": true, "options": [{ "id": "1_1", "label": "1+1" }, { "id": "2_1", "label": "2+1" }] }
        ]
      }
    ]
  },
  painting: { "id": "painting_discovery", "title": "Boya Badana Formu", "steps": [] },
  electric: { "id": "electric_discovery", "title": "Elektrik Hizmeti Formu", "steps": [] },
  renovation: { "id": "renovation_discovery", "title": "Tadilat Formu", "steps": [] },
  moving: { "id": "moving_discovery", "title": "Nakliyat Formu", "steps": [] },
  pest_control: { "id": "pest_discovery", "title": "İlaçlama Formu", "steps": [] }
};

function DiscoveryEditor() {
  const [categoryId, setCategoryId] = useState('plumbing');
  const [jsonContent, setJsonContent] = useState('');
  const [loading, setLoading] = useState(false);

  // Load from Firestore
  const handleLoad = async () => {
    setLoading(true);
    try {
      const data = await fetchDiscoveryForm(categoryId);
      if (data) {
        setJsonContent(JSON.stringify(data, null, 2));
        message.success(`${categoryId} yüklendi.`);
      } else {
        message.info(`${categoryId} için kayıtlı form yok.`);
        setJsonContent('');
      }
    } catch (err) {
      message.error('Yükleme hatası');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const parsed = JSON.parse(jsonContent);
      setLoading(true);
      await upsertDiscoveryForm(categoryId, parsed);
      message.success('Firestore\'a kaydedildi!');
    } catch (err) {
      message.error('Geçersiz JSON veya kayıt hatası');
    } finally {
      setLoading(false);
    }
  };

  const loadTemplate = (key: string) => {
    if (MOCK_TEMPLATES[key]) {
      setJsonContent(JSON.stringify(MOCK_TEMPLATES[key], null, 2));
      setCategoryId(key);
    }
  };

  return (
    <div style={{ marginTop: 20 }}>
      <Title level={4}>Dinamik Keşif Formu Yönetimi</Title>
      <Text type="secondary">
        Mobil uygulamadaki keşif sihirbazını buradan yönetebilirsiniz. Kategori ID'si (slug) uygulamanın beklediği (`plumbing`, `cleaning` vb.) değer olmalıdır.
      </Text>

      <div style={{ marginTop: 20, display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <Card title="Form Editörü" style={{ flex: 1, minWidth: 600 }}>
          <Space style={{ marginBottom: 16 }}>
            <Select
              style={{ width: 200 }}
              value={categoryId}
              onChange={setCategoryId}
              options={[
                { value: 'plumbing', label: 'Su Tesisatı (plumbing)' },
                { value: 'cleaning', label: 'Temizlik (cleaning)' },
                { value: 'painting', label: 'Boya (painting)' },
                { value: 'electric', label: 'Elektrik (electric)' },
                { value: 'renovation', label: 'Tadilat (renovation)' },
                { value: 'moving', label: 'Nakliyat (moving)' },
                { value: 'pest_control', label: 'İlaçlama (pest_control)' },
                { value: 'general', label: 'Genel / Varsayılan' },
              ]}
            />
            <Button onClick={handleLoad} loading={loading}>Firestore'dan Getir</Button>
            <Button type="primary" onClick={handleSave} loading={loading}>Kaydet & Yayınla</Button>
            <Button danger onClick={() => setJsonContent('')}>Temizle</Button>
          </Space>

          <Input.TextArea
            rows={20}
            value={jsonContent}
            onChange={e => setJsonContent(e.target.value)}
            style={{ fontFamily: 'monospace', fontSize: 13 }}
            placeholder='JSON formatında form yapısını buraya yapıştırın...'
          />
        </Card>

        <Card title="Hızlı Şablonlar (Varsayılan)" style={{ width: 300 }}>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Button block onClick={() => loadTemplate('plumbing')}>Su Tesisatı Şablonu</Button>
            <Button block onClick={() => loadTemplate('cleaning')}>Temizlik Şablonu</Button>
            <Button block onClick={() => loadTemplate('painting')}>Boya Şablonu</Button>
            <Button block onClick={() => loadTemplate('electric')}>Elektrik Şablonu</Button>
            <Button block onClick={() => loadTemplate('renovation')}>Tadilat Şablonu</Button>
            <Button block onClick={() => loadTemplate('moving')}>Nakliyat Şablonu</Button>
            <Button block onClick={() => loadTemplate('pest_control')}>İlaçlama Şablonu</Button>
          </Space>
        </Card>
      </div>
    </div>
  );
}

function LayerInput({ onAdd }: { onAdd: (layer: LayerForm) => void }) {
  const [form] = Form.useForm<LayerForm>();
  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={(vals) => {
        onAdd(vals);
        form.resetFields();
      }}
    >
      <Form.Item name="name" label="İş Türü (ör: Arıza)" rules={[{ required: true, message: 'İş türü girin' }]}>
        <Input />
      </Form.Item>
      <Form.Item
        name="details"
        label="Detaylar (virgülle ayırın)"
        rules={[{ required: true, message: 'En az bir detay girin' }]}
      >
        <Input.TextArea rows={2} placeholder="Örn: Su kaçağı, Tıkanıklık, Basınç düşüklüğü" />
      </Form.Item>
      <Button type="dashed" htmlType="submit" block>
        İş türü ekle
      </Button>
    </Form>
  );
}
