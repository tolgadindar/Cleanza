'use client';

import { useEffect } from 'react';
import { Card, Tag, Typography } from 'antd';
import { resolveOfferFinancialBreakdown, formatMoney } from '../lib/pricing';

const { Text } = Typography;

type Props = {
  offer: Record<string, unknown> & { id: string };
  providerName?: string;
  providerCategory?: string;
  adminFinancials?: Record<string, unknown> | null;
};

export default function AdminOfferFinancialCard({
  offer,
  providerName,
  providerCategory,
  adminFinancials,
}: Props) {
  const financials = resolveOfferFinancialBreakdown(offer, adminFinancials);

  useEffect(() => {
    console.log('ADMIN_OFFER_FINANCIAL_BREAKDOWN_RENDERED', {
      offerId: offer.id,
      calculationStatus: financials.calculationStatus,
    });
  }, [offer.id, financials.calculationStatus]);

  return (
    <Card
      size="small"
      style={{ marginBottom: 12 }}
      title={
        <span>
          {providerName || 'Usta'} <Tag>{offer.status as string}</Tag>
        </span>
      }
    >
      <div style={{ display: 'grid', gap: 6 }}>
        <Text type="secondary">Usta UID: {String(offer.providerId ?? '—')}</Text>
        <Text type="secondary">
          Kategori / hizmet: {providerCategory || '—'}
        </Text>
        <Text>Teklif tutarı: {formatMoney(financials.providerAmount)}</Text>
        <Text>
          Teklif tarihi:{' '}
          {offer.createdAt
            ? new Date(offer.createdAt as string | Date).toLocaleString('tr-TR')
            : '—'}
        </Text>
        <Text>Usta hakedişi: {formatMoney(financials.providerPayoutAmount)}</Text>
        <Text strong>
          Müşteri toplam ödemesi: {formatMoney(financials.customerTotal)}
        </Text>
        <Text>Cleanza komisyonu: {formatMoney(financials.platformFeeNet)}</Text>
        <Text>KDV: {formatMoney(financials.platformFeeVat)}</Text>
        <Text>İyzico komisyon tahmini: {formatMoney(financials.iyzicoFeeGross)}</Text>
        <Text>Cleanza net kazanç tahmini: {formatMoney(financials.cleanzaNetAfterIyzico)}</Text>
        {financials.calculationStatus === 'fallback_calculated' ? (
          <Tag color="orange">fallback_calculated</Tag>
        ) : null}
        {offer.note ? <Text type="secondary">Not: {String(offer.note)}</Text> : null}
      </div>
    </Card>
  );
}
