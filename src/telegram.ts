// ─── Telegram Notifications ──────────────────────────────────────────────
// Sends trade notifications via Telegram Bot API.
// Config fields: telegramToken, telegramChatId (set via POST /api/config).

const API_BASE = 'https://api.telegram.org/bot';

let token = '';
let chatId = '';

/** Set Telegram credentials at runtime (called when config is loaded) */
export function setTelegramConfig(telegramToken: string, telegramChatId: string): void {
  token = telegramToken;
  chatId = telegramChatId;
}

/** Check if telegram notifications are configured */
export function isTelegramEnabled(): boolean {
  return token.length > 0 && chatId.length > 0;
}

/**
 * Send a plain text message to the configured Telegram chat.
 * Returns true on success, false on failure (logged).
 */
export async function sendTelegramMessage(text: string): Promise<boolean> {
  if (!isTelegramEnabled()) return false;

  try {
    const url = `${API_BASE}${token}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error(`[telegram] API error ${res.status}: ${body.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[telegram] Request failed: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/** Build a trade notification message */
export function formatTradeMessage(
  side: 'buy' | 'sell' | 'stop-loss' | 'take-profit' | 'sl+tp',
  slug: string,
  outcome: string,
  amountOrShares: number,
  success: boolean,
  errorMsg?: string,
  pnl?: number,
): string {
  const emoji = side === 'buy' ? '🟢' : side === 'sell' ? '🔴' : '⚠️';
  const sideLabel = side.toUpperCase();
  const unit = side === 'buy' ? '$' : 'shares';
  const val = unit === '$' ? `${unit}${amountOrShares.toFixed(2)}` : `${amountOrShares.toFixed(1)} ${unit}`;

  let msg = `${emoji} <b>${sideLabel}</b>  ${slug} | ${outcome}`;
  msg += `\n   ${val}`;

  if (success) {
    if (pnl !== undefined) {
      const sign = pnl >= 0 ? '+' : '';
      msg += `\n   PnL: ${sign}$${pnl.toFixed(2)}`;
    }
    msg += '\n   ✅ Success';
  } else {
    msg += `\n   ❌ Failed: ${(errorMsg || 'unknown').slice(0, 100)}`;
  }

  return msg;
}
