/* global process */
import { randomUUID } from 'node:crypto'
import { products } from '../lib/catalog.js'
import { isTelegramConfigured, sendTelegramMessage } from '../lib/telegram.js'

const attempts = new Map()

function validString(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

function allowRequest(req) {
  const forwardedFor = req.headers['x-forwarded-for']
  const ip = typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : 'unknown'
  const now = Date.now()
  const recent = (attempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000)
  if (recent.length >= 5) return false
  recent.push(now)
  attempts.set(ip, recent)
  return true
}

function formatUzs(value) {
  return `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  if (!allowRequest(req)) return res.status(429).json({ error: 'Too many requests. Please try again later.' })

  const input = req.body && typeof req.body === 'object' ? req.body : {}
  if (input.website) return res.status(200).json({ ok: true })
  if (!validString(input.name, 2, 80) || !validString(input.phone, 9, 20) || !/^[+\d\s()-]{9,20}$/.test(input.phone) || input.phone.replace(/\D/g, '').length < 7) {
    return res.status(400).json({ error: 'A valid name and phone number are required.' })
  }
  if (input.email && (typeof input.email !== 'string' || input.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))) {
    return res.status(400).json({ error: 'Please enter a valid email address.' })
  }
  if (input.items !== undefined && (!Array.isArray(input.items) || input.items.length > 20)) {
    return res.status(400).json({ error: 'Invalid product list.' })
  }

  const items = (input.items || []).map((item) => {
    if (!item || typeof item.id !== 'string' || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 99) return null
    const product = products.find((candidate) => candidate.id === item.id)
    if (!product) return null
    return { id: product.id, name: product.name, quantity: Number(item.quantity), unitPrice: product.price }
  })
  if (items.some((item) => !item)) return res.status(400).json({ error: 'A requested product is no longer available. Refresh the catalog and try again.' })
  if (!isTelegramConfigured()) {
    return res.status(503).json({ error: 'Telegram is not configured on the Vercel project. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.' })
  }

  const id = randomUUID()
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const text = [
    'Yangi Mirnustroy buyurtma',
    `Ism: ${input.name.trim()}`,
    `Telefon: ${input.phone.trim()}`,
    `Email: ${typeof input.email === 'string' ? input.email.trim() : 'Ko‘rsatilmagan'}`,
    `Xabar: ${typeof input.message === 'string' && input.message.trim() ? input.message.trim().slice(0, 1000) : 'Ko‘rsatilmagan'}`,
    items.length ? `Mahsulotlar:\n${items.map((item) => `• ${item.name} × ${item.quantity} — ${formatUzs(item.unitPrice * item.quantity)}`).join('\n')}` : '',
    items.length ? `Taxminiy jami: ${formatUzs(total)}` : '',
    `So‘rov ID: ${id}`,
  ].filter(Boolean).join('\n')

  try {
    await sendTelegramMessage(process.env.TELEGRAM_CHAT_ID, text)
    return res.status(201).json({ ok: true, id, delivery: { telegram: 'sent' } })
  } catch (error) {
    console.error(`Telegram order delivery failed: ${error.message}`)
    return res.status(error.status || 502).json({ error: 'Buyurtma Telegramga yuborilmadi. Vercel Function loglarini tekshiring.' })
  }
}
