import { prisma } from '@/lib/prisma';
import { same } from '@/lib/signals/auth';
import { telegramChatId } from '@/lib/signals/telegram';
import { webhookSecret } from '@/lib/signals/telegram-webhook';
import { processUpdates, type Update } from '@/lib/signals/telegram-inbox';
import { PAIRING_ID, privateChatForPairing, type Pairing } from '@/lib/signals/telegram-pairing';

export const maxDuration = 90;

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !same(req.headers.get('x-telegram-bot-api-secret-token') ?? '', webhookSecret(token))) {
    return new Response(null, { status: 401 });
  }
  try {
    const update: Update = await req.json();
    const m = update.message;
    if (m && m.chat.type === 'private' && m.from?.id === m.chat.id && !m.from.is_bot) {
      if (m.text?.startsWith('/start ')) {
        // Only remember a verified candidate. The existing admin route completes pairing.
        await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM "VixCache" WHERE id = ${PAIRING_ID} FOR UPDATE`;
          const row = await tx.vixCache.findUnique({ where: { id: PAIRING_ID } });
          const pair = row?.data as unknown as Pairing | undefined;
          if (!pair || pair.status !== 'pending' || Date.parse(pair.expiresAt) <= Date.now()) return;
          const chat = privateChatForPairing([update], pair);
          if (!chat) return;
          const webhookChat = pair.webhookChat && pair.webhookChat !== chat ? 'conflict' : chat;
          await tx.vixCache.update({ where: { id: PAIRING_ID }, data: { data: { ...pair, webhookChat } } });
        });
      } else {
        const chat = await telegramChatId();
        if (chat === String(m.chat.id)) await processUpdates([update], token.split(':')[0], chat);
      }
    }
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
