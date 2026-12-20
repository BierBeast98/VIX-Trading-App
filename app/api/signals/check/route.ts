import { scheduledWindow } from '@/lib/trading-hours';
import { NextRequest, NextResponse } from 'next/server';
import { allowed, cronAllowed, sameOrigin } from '@/lib/signals/auth';
import { monitorCronAllowed, recordMonitorRun } from '@/lib/signals/schedule';
import { syncTelegramReceipts } from '@/lib/signals/telegram-inbox';
import { runSignalsCheck } from '@/lib/signals/service';
import { limitBearer } from '@/lib/signals/rate-limit';
export const dynamic = 'force-dynamic';
export const maxDuration = 90;
export async function GET(req: NextRequest) {
  // No protected action or data outside the window, including credential lookups.
  if (!scheduledWindow()) {
    return NextResponse.json({ checked: false, reason: 'outside_schedule' }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  if (!cronAllowed(req) && !await monitorCronAllowed(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const register = process.env.NODE_ENV === 'production' && req.headers.get('host') === 'vix-trading.de';
  return run(true, register);
}
export async function POST(req: NextRequest) {
  const blocked = await limitBearer(req);
  if (blocked) return blocked;
  if (!allowed(req) || !sameOrigin(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return run();
}
async function run(scheduled = false, register = false) {
  const startedAt = new Date().toISOString();
  try {
    const [result, receiptsSynced] = await Promise.all([runSignalsCheck(), syncTelegramReceipts(register).then(() => true, () => false)]);
    if (scheduled) await recordMonitorRun(startedAt, result.checked);
    return NextResponse.json({ ...result, receiptsSynced }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    if (scheduled) await recordMonitorRun(startedAt, false, true);
    return NextResponse.json({ error: 'Signalprüfung fehlgeschlagen; keine Ausführung gebucht' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
