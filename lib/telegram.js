/* global process */
export function isTelegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
}

export async function sendTelegramMessage(chatId, text) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw Object.assign(new Error('Telegram bot token is not configured.'), { status: 503 })

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: AbortSignal.timeout(10000),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || !result.ok) {
    throw Object.assign(new Error(result.description || `Telegram API returned ${response.status}.`), { status: 502 })
  }
  return result.result
}
