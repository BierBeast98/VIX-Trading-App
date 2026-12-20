// ============================================================
// VIX Trading Widget — für die Scriptable App (iOS)
//
// SETUP:
//   1. "Scriptable" kostenlos im App Store installieren
//   2. Dieses Script in Scriptable einfügen (New Script)
//   3. In Scriptable einmal ein separates Script ausführen:
//      Keychain.set("vix-trading-access-key", "DEIN_ZUGANGSSCHLUESSEL")
//      Danach das separate Script mit dem Schlüssel wieder löschen.
//   4. Widget auf dem Home Screen hinzufügen → Scriptable auswählen
//      → dieses Script wählen
// ============================================================

const BASE_URL = "https://vix-trading.de";

// ---- Farben ------------------------------------------------
const BG_COLOR      = new Color("#1C1C1E");
const TEXT_WHITE    = new Color("#FFFFFF");
const TEXT_GRAY     = new Color("#8E8E93");
const GREEN         = new Color("#30D158");
const RED           = new Color("#FF453A");
const DIVIDER_COLOR = new Color("#3A3A3C");

// ---- Daten laden ------------------------------------------
// Scriptable can refresh earlier than requested. Check before every network call.
const snapshotKey = "vix-widget-snapshot-v1";
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", hourCycle: "h23"
});
function marketWindow(date) {
  const parts = clock.formatToParts(date);
  const day = parts.find(p => p.type === "weekday").value;
  const hour = Number(parts.find(p => p.type === "hour").value);
  return day !== "Sat" && day !== "Sun" && hour >= 8 && hour < 22;
}
function nextRefresh(now) {
  if (marketWindow(now)) return new Date(now.getTime() + 300000);
  const hour = 3600000;
  let time = Math.floor(now.getTime() / hour) * hour + hour;
  while (!marketWindow(new Date(time))) time += hour;
  return new Date(time);
}
async function widgetData() {
  if (!marketWindow(new Date())) {
    try {
      if (Keychain.contains(snapshotKey)) {
        return { ok: true, cached: true, data: JSON.parse(Keychain.get(snapshotKey)) };
      }
    } catch {}
    return { ok: false, paused: true, error: "Noch kein Kursstand gespeichert. Aktualisierung ab 08 Uhr am nächsten Handelstag." };
  }
  const result = await fetchData();
  if (result.ok) {
    try { Keychain.set(snapshotKey, JSON.stringify(result.data)); } catch {}
  }
  return result;
}

async function fetchData() {
  const url = "https://vix-trading.de/api/widget";
  let rawText = null;
  try {
    if (!Keychain.contains("vix-trading-access-key")) throw new Error("Zugangsschlüssel im Scriptable-Schlüsselbund fehlt");
    const req = new Request(url);
    req.headers = { Authorization: `Bearer ${Keychain.get("vix-trading-access-key")}` };
    req.timeoutInterval = 15;
    rawText = await req.loadString();
    const json = JSON.parse(rawText);
    if (json.error) throw new Error("Widget-Zugriff fehlgeschlagen: " + json.error);
    return { ok: true, data: json, url };
  } catch (e) {
    return {
      ok: false,
      error: String(e),
      url,
      raw: rawText ? rawText.substring(0, 120) : "no response",
    };
  }
}

// ---- Hilfsfunktionen --------------------------------------
function colorForChange(pct) {
  if (pct === null || pct === undefined) return TEXT_GRAY;
  return pct >= 0 ? GREEN : RED;
}

function fmtPct(pct) {
  if (pct === null || pct === undefined) return "—";
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

function fmtPrice(price, symbol) {
  if (price === null || price === undefined) return "—";
  if (symbol === "ES=F" || price > 1000) {
    return price.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return price.toFixed(2);
}

// ---- Zeile für einen Markt --------------------------------
function addMarketRow(stack, symbol, price, changePct) {
  const row = stack.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  const sym = row.addText(symbol);
  sym.font = Font.boldSystemFont(15);
  sym.textColor = TEXT_WHITE;
  sym.minimumScaleFactor = 0.7;

  row.addSpacer();

  const rightStack = row.addStack();
  rightStack.layoutVertically();
  rightStack.addSpacer(1);

  const priceLabel = rightStack.addText(fmtPrice(price, symbol));
  priceLabel.font = Font.mediumSystemFont(15);
  priceLabel.textColor = TEXT_WHITE;
  priceLabel.rightAlignText();
  priceLabel.minimumScaleFactor = 0.7;

  const pctLabel = rightStack.addText(fmtPct(changePct));
  pctLabel.font = Font.mediumSystemFont(13);
  pctLabel.textColor = colorForChange(changePct);
  pctLabel.rightAlignText();

  rightStack.addSpacer(1);
}

// ---- Zeile für eine offene Position -----------------------
function addPositionRow(stack, pos) {
  const row = stack.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  const nameLabel = row.addText(pos.name || pos.direction || "Pos");
  nameLabel.font = Font.systemFont(12);
  nameLabel.textColor = TEXT_GRAY;
  nameLabel.minimumScaleFactor = 0.6;

  row.addSpacer();

  const rightStack = row.addStack();
  rightStack.layoutVertically();

  const currentLabel = rightStack.addText(pos.currentPrice != null ? pos.currentPrice.toFixed(4) : "—");
  currentLabel.font = Font.mediumSystemFont(12);
  currentLabel.textColor = TEXT_WHITE;
  currentLabel.rightAlignText();

  const pnlColor = pos.pnlPct >= 0 ? GREEN : RED;
  const pnlSign = pos.pnlPct >= 0 ? "+" : "";
  const pnlLabel = rightStack.addText(`${pnlSign}${pos.pnlPct.toFixed(2)}%`);
  pnlLabel.font = Font.mediumSystemFont(11);
  pnlLabel.textColor = pnlColor;
  pnlLabel.rightAlignText();
}

// ---- Trennlinie -------------------------------------------
function addDivider(stack) {
  const div = stack.addStack();
  div.backgroundColor = DIVIDER_COLOR;
  div.size = new Size(0, 1);
  div.addSpacer();
}

// ---- Widget aufbauen --------------------------------------
async function buildWidget(result) {
  const widget = new ListWidget();
  widget.backgroundColor = BG_COLOR;
  widget.setPadding(14, 14, 14, 14);
  widget.refreshAfterDate = nextRefresh(new Date());

  // ── Fehlerfall: zeige Fehlermeldung zur Diagnose ─────────
  if (!result || !result.ok) {
    const t1 = widget.addText(result?.paused ? "Handelspause" : "Fehler:");
    t1.textColor = RED;
    t1.font = Font.boldSystemFont(12);
    widget.addSpacer(4);

    const t2 = widget.addText(result?.error || "Unbekannter Fehler");
    t2.textColor = TEXT_GRAY;
    t2.font = Font.systemFont(10);
    t2.minimumScaleFactor = 0.4;
    widget.addSpacer(4);

    if (result?.paused) return widget;
    const rawInfo = result?.raw || "—";
    const t3 = widget.addText("Raw: " + rawInfo);
    t3.textColor = TEXT_GRAY;
    t3.font = Font.systemFont(9);
    t3.minimumScaleFactor = 0.3;

    return widget;
  }

  const data = result.data;

  const root = widget.addStack();
  root.layoutVertically();
  root.spacing = 0;

  // Header
  const header = root.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const title = header.addText("Mein Watchlist →");
  title.font = Font.boldSystemFont(13);
  title.textColor = TEXT_WHITE;
  title.minimumScaleFactor = 0.7;

  root.addSpacer(8);

  // Marktzeilen
  const markets = data.markets || [];
  for (let i = 0; i < markets.length; i++) {
    const m = markets[i];
    addMarketRow(root, m.symbol, m.price, m.changePct);
    if (i < markets.length - 1 || (data.positions && data.positions.length > 0)) {
      root.addSpacer(6);
    }
  }

  // Offene Positionen (nur bei Medium-Widget)
  const positions = data.positions || [];
  if (positions.length > 0 && config.widgetFamily !== "small") {
    root.addSpacer(4);
    addDivider(root);
    root.addSpacer(4);

    for (const pos of positions) {
      addPositionRow(root, pos);
      root.addSpacer(4);
    }
  }

  root.addSpacer();

  // Zeitstempel unten
  const updatedAt = data.updatedAt ? new Date(data.updatedAt) : new Date();
  const timeStr = updatedAt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const day = updatedAt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  const timeLabel = root.addText(`${result.cached ? "Gespeichert" : "Stand"}: ${day} ${timeStr}`);
  timeLabel.font = Font.systemFont(9);
  timeLabel.textColor = TEXT_GRAY;

  return widget;
}

// ---- Main -------------------------------------------------
const result = await widgetData();
const widget = await buildWidget(result);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}

Script.complete();
