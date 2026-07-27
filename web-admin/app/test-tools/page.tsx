'use client';

import Link from 'next/link';

/** @deprecated Redirect target retired — see admin/test-tools */
export default function LegacyTestToolsRetiredRedirectPage() {
  return (
    <div style={{ padding: 32, maxWidth: 640, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 12 }}>Test araçları kullanımdan kaldırıldı</h1>
      <p style={{ lineHeight: 1.6, color: '#444' }}>
        Bu rota artık aktif değildir. Üretim CRM: Flutter <code>#/crm/dashboard</code>.
      </p>
      <p style={{ marginTop: 16 }}>
        <Link href="https://admin.cleanza.com.tr/#/crm/dashboard" style={{ color: '#2F3E2E', fontWeight: 600 }}>
          admin.cleanza.com.tr → CRM
        </Link>
      </p>
    </div>
  );
}
