/* global process */
import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'
import { products } from '../lib/catalog.js'
import { sendTelegramMessage } from '../lib/telegram.js'

function secretMatches(received, expected) {
  if (typeof received !== 'string' || !expected) return false
  const actualBytes = Buffer.from(received)
  const expectedBytes = Buffer.from(expected)
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  if (!secretMatches(req.headers['x-telegram-bot-api-secret-token'], process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return res.status(401).json({ error: 'Unauthorized webhook request.' })
  }

  const message = req.body?.message
  if (!message?.text || !message.chat?.id || message.from?.is_bot) return res.status(200).json({ ok: true })

  const command = message.text.trim().split(/\s+/, 1)[0].split('@', 1)[0].toLowerCase()
  let text
  if (command === '/start' || command === '/help') {
    text = [
      'Assalomu alaykum! Mirnustroy quyosh panellari va energiya yechimlariga xush kelibsiz.',
      'Buyruqlar:',
      '/id — ushbu chat ID’sini ko‘rsatish',
      '/catalog — mahsulotlar va narxlar',
      '/contact — savdo bo‘limi bilan bog‘lanish',
      process.env.PUBLIC_SITE_URL ? `Sayt: ${process.env.PUBLIC_SITE_URL}` : '',
    ].filter(Boolean).join('\n')
  } else if (command === '/id') {
    text = `Ushbu chat ID: ${message.chat.id}`
  } else if (command === '/catalog' || command === '/products') {
    text = `Mirnustroy mahsulotlari:\n${products.map((product) => `${product.name} — ${new Intl.NumberFormat('uz-UZ').format(product.price)} so‘m`).join('\n')}`
  } else if (command === '/contact') {
    text = `Savdo bo‘limi: +998 71 200 00 00\nEmail: info@nursolar.uz${process.env.PUBLIC_SITE_URL ? `\nSayt: ${process.env.PUBLIC_SITE_URL}` : ''}`
  } else {
    text = 'Buyruq topilmadi. Chat ID uchun /id, mahsulotlar uchun /catalog, aloqa uchun /contact yuboring.'
  }

  try {
    await sendTelegramMessage(message.chat.id, text)
    return res.status(200).json({ ok: true })
  } catch (error) {
    console.error(`Telegram webhook reply failed: ${error.message}`)
    return res.status(502).json({ error: 'Could not reply to Telegram update.' })
  }
}
