/* global process, Buffer */
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { products as defaultProducts } from './lib/catalog.js'

const root = dirname(fileURLToPath(import.meta.url))
const storage = resolve(root, 'data')
const port = Number(process.env.PORT || 3001)
const host = process.env.HOST || '127.0.0.1'
const requestsPath = resolve(storage, 'requests.json')
const productsPath = resolve(storage, 'products.json')
const subscriptionsPath = resolve(storage, 'subscribers.json')
const attempts = new Map()
const updateQueues = new Map()
const isAllowedOrigin = (origin) => /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)

async function load(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

async function save(path, data) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
}

async function updateFile(path, fallback, update) {
  const previous = updateQueues.get(path) || Promise.resolve()
  const current = previous.then(async () => {
    const data = await load(path, fallback)
    const result = await update(data)
    await save(path, data)
    return result
  })
  updateQueues.set(path, current.catch(() => {}))
  return current
}

function respond(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function body(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 65536) throw Object.assign(new Error('Request body too large'), { status: 413 })
  }
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { status: 400 })
  }
}

function rateLimit(req) {
  const ip = req.socket.remoteAddress || 'unknown'
  const now = Date.now()
  const recent = (attempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000)
  if (recent.length >= 5) return false
  recent.push(now)
  attempts.set(ip, recent)
  return true
}

function validString(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

function formatUzs(value) {
  return `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`
}

function isAdmin(req) {
  const expected = process.env.SOLAR_ADMIN_TOKEN
  const provided = req.headers.authorization?.replace(/^Bearer\s+/i, '') || ''
  if (!expected || !provided) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function telegramRequest(method, payload, timeout = 10000) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not configured.')
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeout),
  })
  const result = await response.json()
  if (!response.ok || !result.ok) {
    throw Object.assign(new Error(result.description || `Telegram API returned ${response.status}.`), { code: result.error_code || response.status })
  }
  return result.result
}

async function notify(payload) {
  const delivery = { telegram: 'not-configured', email: 'not-configured' }
  const tasks = []
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    const text = [
      'Yangi Mirnustroy so‘rovi',
      `Ism: ${payload.name || 'Ko‘rsatilmagan'}`,
      `Telefon: ${payload.phone || 'Ko‘rsatilmagan'}`,
      `Email: ${payload.email || 'Ko‘rsatilmagan'}`,
      `Xabar: ${payload.message || 'Ko‘rsatilmagan'}`,
      payload.items?.length ? `Mahsulotlar:\n${payload.items.map((item) => `• ${item.name} × ${item.quantity} — ${formatUzs(item.unitPrice * item.quantity)}`).join('\n')}` : '',
      payload.items?.length ? `Taxminiy jami: ${formatUzs(payload.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0))}` : '',
      `So‘rov ID: ${payload.id}`,
    ].filter(Boolean).join('\n')
    tasks.push({
      name: 'telegram',
      send: () => telegramRequest('sendMessage', { chat_id: process.env.TELEGRAM_CHAT_ID, text }),
    })
  } else if (process.env.TELEGRAM_BOT_TOKEN) {
    console.warn('Telegram request notifications are disabled because TELEGRAM_CHAT_ID is not configured.')
  }
  if (process.env.MAIL_WEBHOOK_URL) {
    tasks.push({
      name: 'email',
      send: async () => {
        const response = await fetch(process.env.MAIL_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(process.env.MAIL_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.MAIL_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10000),
        })
        if (!response.ok) throw new Error(`Email webhook returned ${response.status}.`)
      },
    })
  }
  await Promise.all(tasks.map(async ({ name, send }) => {
    try {
      await send()
      delivery[name] = 'sent'
    } catch (error) {
      delivery[name] = 'failed'
      console.error(`${name} notification failed: ${error.message}`)
    }
  }))
  if (!tasks.length) console.warn('No external delivery configured; request is stored for the admin panel.')
  return delivery
}

async function answerBotMessage(update) {
  const message = update.message
  if (!message?.text || !message.chat?.id || message.from?.is_bot) return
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
    const catalog = await load(productsPath, defaultProducts)
    const items = catalog.slice(0, 15).map((product) => `${product.name} — ${formatUzs(product.price)}`)
    text = items.length ? `Mirnustroy mahsulotlari:\n${items.join('\n')}` : 'Hozircha katalog bo‘sh.'
  } else if (command === '/contact') {
    text = `Savdo bo‘limi: +998 71 200 00 00\nEmail: info@nursolar.uz${process.env.PUBLIC_SITE_URL ? `\nSayt: ${process.env.PUBLIC_SITE_URL}` : ''}`
  } else {
    text = 'Buyruq topilmadi. Chat ID uchun /id, mahsulotlar uchun /catalog, aloqa uchun /contact yuboring.'
  }
  await telegramRequest('sendMessage', { chat_id: message.chat.id, text })
}

async function pollTelegramBot() {
  if (!process.env.TELEGRAM_BOT_TOKEN) return
  try {
    const webhook = await telegramRequest('getWebhookInfo', {})
    if (webhook.url) {
      console.error('Telegram bot polling is disabled: a webhook is already configured. Remove it in BotFather or switch this integration to webhook mode.')
      return
    }
  } catch (error) {
    console.error(`Telegram bot could not start polling: ${error.message}`)
    return
  }

  let offset = 0
  while (true) {
    try {
      const updates = await telegramRequest('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }, 35000)
      for (const update of updates) {
        offset = Math.max(offset, update.update_id + 1)
        try {
          await answerBotMessage(update)
        } catch (error) {
          console.error(`Telegram bot reply failed: ${error.message}`)
        }
      }
    } catch (error) {
      console.error(`Telegram bot polling failed: ${error.message}`)
      if (error.code === 409) return
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 3000))
    }
  }
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  const route = url.pathname
  try {
    if (route === '/api/health' && req.method === 'GET') {
      return respond(res, 200, {
        ok: true,
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      })
    }
    if (route === '/api/products' && req.method === 'GET') return respond(res, 200, await load(productsPath, defaultProducts))

    if (route === '/api/requests' && req.method === 'POST') {
      if (!rateLimit(req)) return respond(res, 429, { error: 'Too many requests. Please try again later.' })
      const input = await body(req)
      if (input.website) return respond(res, 200, { ok: true })
      if (!validString(input.name, 2, 80) || !validString(input.phone, 9, 20) || !/^[+\d\s()-]{9,20}$/.test(input.phone) || input.phone.replace(/\D/g, '').length < 7) return respond(res, 400, { error: 'A valid name and phone number are required.' })
      if (input.email && (typeof input.email !== 'string' || input.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))) return respond(res, 400, { error: 'Please enter a valid email address.' })
      if (input.items !== undefined && (!Array.isArray(input.items) || input.items.length > 20)) return respond(res, 400, { error: 'Invalid product list.' })
      const catalog = await load(productsPath, defaultProducts)
      const items = (input.items || []).map((item) => {
        if (!item || typeof item.id !== 'string' || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 99) return null
        const product = catalog.find((candidate) => candidate.id === item.id)
        if (!product) return null
        return { id: product.id, name: product.name, quantity: Number(item.quantity), unitPrice: Number(product.price) }
      })
      if (items.some((item) => !item)) return respond(res, 400, { error: 'A requested product is no longer available. Refresh the catalog and try again.' })
      const entry = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        status: 'new',
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: typeof input.email === 'string' ? input.email.trim().slice(0, 120) : '',
        message: typeof input.message === 'string' ? input.message.trim().slice(0, 1000) : '',
        language: ['UZ', 'RU', 'EN'].includes(input.language) ? input.language : 'UZ',
        items,
      }
      await updateFile(requestsPath, [], (entries) => entries.unshift(entry))
      const delivery = await notify(entry)
      return respond(res, 201, { ok: true, id: entry.id, delivery })
    }

    if (route === '/api/newsletter' && req.method === 'POST') {
      if (!rateLimit(req)) return respond(res, 429, { error: 'Too many requests. Please try again later.' })
      const input = await body(req)
      if (input.website) return respond(res, 200, { ok: true })
      if (typeof input.email !== 'string' || input.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return respond(res, 400, { error: 'A valid email address is required.' })
      await updateFile(subscriptionsPath, [], (subscribers) => {
        if (!subscribers.some((item) => item.email.toLowerCase() === input.email.trim().toLowerCase())) {
          subscribers.push({ email: input.email.trim().toLowerCase(), createdAt: new Date().toISOString() })
        }
      })
      return respond(res, 201, { ok: true })
    }

    if (route.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return respond(res, 401, { error: 'Admin authorization required.' })
      if (route === '/api/admin/requests' && req.method === 'GET') return respond(res, 200, await load(requestsPath, []))
      if (route === '/api/admin/products' && req.method === 'GET') return respond(res, 200, await load(productsPath, defaultProducts))
      if (route === '/api/admin/products' && req.method === 'POST') {
        const product = await body(req)
        if (!validString(product.name, 2, 120) || !validString(product.brand, 2, 80) || !['panel', 'inverter', 'battery'].includes(product.kind) || !Number.isFinite(Number(product.price)) || Number(product.price) < 0) return respond(res, 400, { error: 'Please provide a name, brand, valid type and non-negative price.' })
        const entry = { ...product, id: randomUUID(), price: Number(product.price), power: Number(product.power) || 0, efficiency: Number(product.efficiency) || 0, warranty: Number(product.warranty) || 0 }
        await updateFile(productsPath, defaultProducts, (products) => products.push(entry))
        return respond(res, 201, entry)
      }
      const productMatch = route.match(/^\/api\/admin\/products\/([^/]+)$/)
      if (productMatch) {
        const productId = decodeURIComponent(productMatch[1])
        if (req.method === 'DELETE') {
          const removed = await updateFile(productsPath, defaultProducts, (products) => {
            const index = products.findIndex((product) => product.id === productId)
            return index < 0 ? false : products.splice(index, 1).length > 0
          })
          if (!removed) return respond(res, 404, { error: 'Product not found.' })
          return respond(res, 200, { ok: true })
        }
        if (req.method === 'PUT') {
          const input = await body(req)
          const updated = await updateFile(productsPath, defaultProducts, (products) => {
            const index = products.findIndex((product) => product.id === productId)
            if (index < 0) return null
            const next = { ...products[index], ...input, id: products[index].id }
            if (!validString(next.name, 2, 120) || !validString(next.brand, 2, 80) || !['panel', 'inverter', 'battery'].includes(next.kind) || !Number.isFinite(Number(next.price)) || Number(next.price) < 0) throw Object.assign(new Error('Invalid product data.'), { status: 400 })
            products[index] = { ...next, price: Number(next.price) }
            return products[index]
          })
          if (!updated) return respond(res, 404, { error: 'Product not found.' })
          return respond(res, 200, updated)
        }
      }
      return respond(res, 404, { error: 'Admin endpoint not found.' })
    }
    return respond(res, 404, { error: 'Not found.' })
  } catch (error) {
    console.error(error)
    return respond(res, error.status || 500, { error: error.status ? error.message : 'Unexpected server error.' })
  }
})

server.listen(port, host, () => {
  console.log(`Mirnustroy API listening on http://${host}:${port}`)
  pollTelegramBot()
})
