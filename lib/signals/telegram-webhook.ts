import { createHmac } from 'node:crypto';
import { telegramCall } from './telegram';

export const webhookURL = 'https://vix-trading.de/api/telegram/webhook';

export function webhookSecret(token: string) {
  return createHmac('sha256', token).update(webhookURL).digest('hex');
}

// Telegram forbids polling while a webhook is registered. Never replace another integration.
export async function webhookActive(token: string, register: boolean) {
  const info = await telegramCall('getWebhookInfo');
  if (info.url && info.url !== webhookURL) throw new Error('Anderer Telegram-Webhook aktiv');
  if (info.url === webhookURL) return true;
  if (!register || info.url !== '') return false;
  try {
    return await telegramCall('setWebhook', {
      url: webhookURL, secret_token: webhookSecret(token),
      allowed_updates: ['message'], max_connections: 1, drop_pending_updates: false,
    }) === true;
  } catch {
    // The existing poller remains available when registration fails.
    console.error('[telegram] webhook registration failed');
    return false;
  }
}
