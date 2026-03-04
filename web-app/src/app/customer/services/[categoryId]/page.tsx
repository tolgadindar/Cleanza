import CategoryClient from './CategoryClient';

export function generateStaticParams() {
    return [{ categoryId: 'default' }];
}

export default async function ServiceDetailPage({ params }: { params: Promise<{ categoryId: string }> }) {
    const p = await params;
    return <CategoryClient categoryId={p.categoryId} />;
}
