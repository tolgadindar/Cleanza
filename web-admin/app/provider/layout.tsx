import AuthGuard from '../../components/AuthGuard';
import LayoutShell from '../../components/LayoutShell';

export default function ProviderLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <LayoutShell>{children}</LayoutShell>
    </AuthGuard>
  );
}
