'use client';

import Link from 'next/link';

/**
 * Legacy web-admin test tools — retired (Web P2).
 * Production admin authority is Flutter CRM on admin.cleanza.com.tr.
 */
export default function LegacyTestToolsRetiredPage() {
  return (
    <div style={{ padding: 32, maxWidth: 640, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 12 }}>Test araçları kullanımdan kaldırıldı</h1>
      <p style={{ lineHeight: 1.6, color: '#444' }}>
        Bu Next.js yönetim paneli artık üretim yetkisi taşımaz. Personel işlemleri için
        Flutter CRM kullanın.
      </p>
      <p style={{ marginTop: 16 }}>
        <Link href="https://admin.cleanza.com.tr/#/crm/dashboard" style={{ color: '#2F3E2E', fontWeight: 600 }}>
          admin.cleanza.com.tr → CRM
        </Link>
      </p>
      <p style={{ marginTop: 24, fontSize: 13, color: '#777' }}>
        Ayrıntılar: <code>web-admin/LEGACY.md</code>
      </p>
    </div>
  );
}
