const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./load-ts.cjs');
const { scheduledWindow, nextPoll } = require('../lib/trading-hours.ts');

test('Berlin schedule covers all 168 offset signal checks and archive slots in winter and summer', () => {
  for (const [date, hour] of [['2027-01-04', 7], ['2027-07-05', 6]]) {
    for (const offset of [0, 1]) {
      const slots = [];
      for (let i = offset; i < 1440; i += 5) {
        if (scheduledWindow(new Date(Date.parse(date) + i * 60000))) slots.push(i);
      }
      assert.equal(slots.length, 168);
      assert.equal(slots[0], hour * 60 + offset);
      assert.equal(slots.at(-1), (hour + 14) * 60 - 5 + offset);
    }
  }
});
test('open browser resumes at 08:00 after both DST changes', () => {
  for (const [friday, monday] of [
    ['2027-03-26T20:59:59Z', '2027-03-29T06:00:00Z'],
    ['2027-10-29T19:59:59Z', '2027-11-01T07:00:00Z'],
  ]) {
    const now = new Date(friday);
    assert.equal(+now + nextPoll(now, 30000), Date.parse(monday));
  }
});
test('closed window skips archive and signals before consulting any credentials or storage', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-03T11:00:00Z') });
  const archive = require('../app/api/archive/collect/route.ts');
  const signal = require('../app/api/signals/check/route.ts');
  for (const handler of [archive.POST, signal.GET]) {
    const res = await handler({ get headers() { throw Error('unexpected auth'); } });
    assert.equal((await res.json()).reason, 'outside_schedule');
  }
});
test('webhook rejects missing credentials and processes only paired private messages', async t => {
  const tg = require('../lib/signals/telegram.ts');
  const inbox = require('../lib/signals/telegram-inbox.ts');
  const { webhookSecret } = require('../lib/signals/telegram-webhook.ts');
  const { POST } = require('../app/api/telegram/webhook/route.ts');
  const token = '123:unit-test-only';
  const original = process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN = token;
  t.after(() => { if (original) process.env.TELEGRAM_BOT_TOKEN = original; else delete process.env.TELEGRAM_BOT_TOKEN; });
  const chat = t.mock.method(tg, 'telegramChatId', async () => '9');
  const handle = t.mock.method(inbox, 'processUpdates', async () => {});
  assert.equal((await POST(new Request('https://example.test'))).status, 401);
  assert.equal(chat.mock.callCount(), 0);
  for (const id of [8, 9]) {
    const res = await POST(new Request('https://example.test', {
      method: 'POST', headers: { 'x-telegram-bot-api-secret-token': webhookSecret(token) },
      body: JSON.stringify({ message: { chat: { id, type: 'private' }, from: { id, is_bot: false }, text: 'test' } }),
    }));
    assert.equal(res.status, 204);
  }
  assert.equal(handle.mock.callCount(), 1);
});
test('webhook registration retains pending updates and preserves foreign integrations', async t => {
  const tg = require('../lib/signals/telegram.ts');
  const { webhookURL, webhookActive } = require('../lib/signals/telegram-webhook.ts');
  let url = 'https://other.example/';
  const call = t.mock.method(tg, 'telegramCall', async method => method === 'getWebhookInfo' ? { url } : true);
  await assert.rejects(webhookActive('token', true));
  url = webhookURL;
  assert.equal(await webhookActive('token', true), true);
  url = '';
  assert.equal(await webhookActive('token', false), false);
  assert.equal(await webhookActive('token', true), true);
  const registrations = call.mock.calls.filter(c => c.arguments[0] === 'setWebhook');
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].arguments[1].drop_pending_updates, false);
});
