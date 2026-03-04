import ChatClient from './ChatClient';

export function generateStaticParams() {
    return [{ chatId: 'default' }];
}

export default async function ChatDetailPage({ params }: { params: Promise<{ chatId: string }> }) {
    const p = await params;
    return <ChatClient chatId={p.chatId} />;
}
