/* global process */
import { isTelegramConfigured, sendTelegramMessage } from '../lib/telegram.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  const input = req.body && typeof req.body === 'object' ? req.body : {}
  if (input.website) return res.status(200).json({ ok: true })
  if (typeof input.email !== 'string' || input.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    return res.status(400).json({ error: 'A valid email address is required.' })
  }
  if (!isTelegramConfigured()) {
    return res.status(503).json({ error: 'Telegram is not configured on the Vercel project.' })
  }

  try {
    await sendTelegramMessage(process.env.TELEGRAM_CHAT_ID, `Yangi Mirnustroy yangiliklar obunasi\nEmail: ${input.email.trim()}`)
    return res.status(201).json({ ok: true })
  } catch (error) {
    console.error(`Telegram newsletter delivery failed: ${error.message}`)
    return res.status(error.status || 502).json({ error: 'Obuna Telegramga yuborilmadi. Vercel Function loglarini tekshiring.' })
  }
}
