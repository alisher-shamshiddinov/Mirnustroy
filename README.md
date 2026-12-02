# Mirnustroy — quyosh energiyasi sayti

O‘zbekiston bozoriga mo‘ljallangan, UZ/RU/EN tillaridagi, moslashuvchan quyosh energiyasi vitrinasidir. Frontend React va Vite’da; API esa tashqi kutubxonalarsiz Node.js’da ishlaydi.

## Loyiha tuzilishi

```text
.
├── index.html              # SEO metama’lumotlari va schema.org
├── server.js               # API, so‘rovlar, katalog va admin API
├── api/                    # Vercel serverless API va Telegram webhook
├── vercel.json             # Vercel build sozlamalari
├── .env.example            # Maxfiy qiymatlarsiz environment namunasi
├── public/
│   ├── admin.html           # Admin panel
│   ├── admin.js
│   ├── admin.css
│   ├── datasheet.html       # Chop etiladigan texnik varaq
│   ├── datasheet.js
│   ├── datasheet.css
│   ├── 404.html
│   ├── robots.txt
│   └── sitemap.xml
└── src/
    ├── App.jsx              # Sayt va interaktiv funksiyalar
    ├── App.css
    ├── index.css
    └── main.jsx
```

## Ishga tushirish

Talablar: Node.js `^20.19.0` yoki `>=22.12.0` va repodagi npm bog‘liqliklari (Vite 8 talabi).

1. Bog‘liqliklarni o‘rnating: `npm install`
2. PowerShell oynasida admin tokenini va API’ni ishga tushiring:

   ```powershell
   $env:SOLAR_ADMIN_TOKEN = "o'zingiz_tanlagan_uzun_va_maxfiy_token"
   node server.js
   ```

3. Boshqa terminal oynasida frontendni ishga tushiring: `npm run dev`
4. Saytni Vite ko‘rsatgan manzilda, admin panelni esa `/admin.html` manzilida oching.
5. Admin panelga kirishda `SOLAR_ADMIN_TOKEN` qiymatini kiriting.

API `http://localhost:3001` manzilida ishlaydi. So‘rovlar va mahsulotlar birinchi yozuvda `data/` ichidagi JSON fayllariga saqlanadi. Papka avtomatik yaratiladi. API o‘chiq bo‘lsa katalogning boshlang‘ich mahsulotlari ko‘rinadi, biroq formalar yuborilmaydi.

Mahalliy `.env` faylidan foydalanish uchun `.env.example` nusxasini `.env` deb saqlab, placeholder qiymatlarni o‘zingiz yangilang. `.env` Git’ga qo‘shilmaydi. Node serverini `node --env-file=.env server.js` bilan ishga tushiring; Vite `VITE_` o‘zgaruvchilarni `.env` faylidan o‘zi o‘qiydi.

### Telegram botni lokal ulash

Saytdan kelgan arizalar admin chatiga, mahsulot nomi/miqdori va narx jami bilan yuboriladi. Bot `/start`, `/help`, `/id`, `/catalog` va `/contact` buyruqlariga javob beradi.

1. BotFather’da chatga yuborilgan eski tokenni `/revoke` bilan bekor qiling va yangisini oling. Tokenni sayt kodiga, `VITE_` o‘zgaruvchisiga yoki chatga qo‘ymang.
2. Telegram’da botingizni ochib, `/start` yuboring.
3. Loyiha papkasida yangi PowerShell oynasini oching. Tokenni shu oynada vaqtincha environment o‘zgaruvchisiga kiriting va chat ID’ni oling. Tokenni bu yerga yoki chatga yubormang:

   ```powershell
   $env:TELEGRAM_BOT_TOKEN = Read-Host "BotFather bergan yangi token"
   $updates = Invoke-RestMethod "https://api.telegram.org/bot$env:TELEGRAM_BOT_TOKEN/getUpdates"
   $updates.result[-1].message.chat.id
   ```

   Chiqqan raqam — `TELEGRAM_CHAT_ID`. Guruh uchun botni guruhga qo‘shib, guruhda xabar yuboring; guruh ID’si manfiy bo‘lishi mumkin. `getUpdates` bo‘sh bo‘lsa, botga yana `/start` yuboring va buyruqni qayta bajaring. Xuddi shu bot tokenidan boshqa server/process polling qilmasin.
4. Shu PowerShell oynasida API serverini sozlab ishga tushiring. Chat ID uchun 3-qadamda chiqqan sonni kiriting:

```powershell
$env:TELEGRAM_CHAT_ID = Read-Host "Telegram chat ID raqami"
$env:PUBLIC_SITE_URL = "https://sizning-domeningiz.uz"
node server.js
```

Server oynasini ochiq qoldiring. Boshqa PowerShell oynasida ulanish holatini tekshiring:

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/health | ConvertTo-Json
```

`ok` va `telegramConfigured` ikkalasi ham `true` bo‘lishi kerak. `telegramConfigured: false` chiqsa, API ishlayotgan PowerShell oynasida token yoki chat ID sozlanmagan. API’ni qayta ishga tushirganda muhit o‘zgaruvchilarini shu oynada yana kiriting.

5. Uchinchi PowerShell oynasida frontendni ishga tushiring:

```powershell
$env:VITE_TELEGRAM_BOT_USERNAME = "BotUsername"
npm run dev
```

Telegram username’i `@` belgisiz yoziladi. Botda webhook oldindan sozlangan bo‘lsa, polling ishlamaydi — webhook’ni olib tashlang yoki alohida bot ishlating.

6. Saytda mahsulotni savatga qo‘shing → **Buyurtmani rasmiylashtirish** tugmasini bosing → ism va telefon raqamini kiriting va formani yuboring. Buyurtmadagi mahsulotlar, miqdor va jami narx Telegram chatiga keladi. `telegramConfigured: true` bo‘lsa-yu Telegramga xabar kelmasa, `node server.js` ishlayotgan oynadagi xatoni tekshiring. Sayt request ID ko‘rsatib, Telegramga yuborilmaganini aytsa, so‘rov serverda saqlangan bo‘ladi; takroriy buyurtma yaratmaslik uchun formani qayta yubormang.

Saytda **“So‘rov yuborilmadi”** xatosi chiqsa, ko‘pincha API serveri ishlamayotgan yoki brauzer API’ga ulana olmayotgan bo‘ladi: `node server.js` buyrug‘i alohida PowerShell oynasida ishlayotganini va `/api/health` manzili `ok: true` qaytarayotganini tekshiring. Forma endi API ulanish xatosini va server yuborgan xabarni ko‘rsatadi. So‘rov `/api/requests` orqali avval saqlanadi, keyin Telegram’ga yuboriladi.

### Telegram guruh ID’sini topish

Bot guruhda ishlayotgan bo‘lsa, guruhga `/id@BotUsername` yuboring (`BotUsername` o‘rniga bot username’ini yozing). Bot `Ushbu chat ID: -100...` deb javob beradi. ID’dagi `-` belgisini olib tashlamasdan `TELEGRAM_CHAT_ID` sifatida sozlang. Lokal rejimda API (`node server.js`) ishlashi, Vercel’da esa webhook sozlangan bo‘lishi kerak. Bot javob bermasa, server yoki Vercel deployment/webhook ishlayotganini tekshiring. Bu usulda tokenni guruhga yuborish shart emas.

### Email bildirishnomalari

Email jo‘natishni pochta xizmati webhook’iga ulang:

```powershell
$env:MAIL_WEBHOOK_URL = "https://your-mail-provider.example/send"
$env:MAIL_WEBHOOK_TOKEN = "provider_token"
```

Webhook so‘rov matni JSON ko‘rinishida POST qilinadi. Ushbu URL va tokenni hech qachon frontend kodiga joylamang. Tashqi bildirishnoma sozlanmasa, so‘rov admin panelda saqlanadi va server konsolida ogohlantirish chiqadi.

## Build va tekshiruv

```powershell
npm run build
npm run lint
```

## Joylashtirish

- **Vercel:** quyidagi “Vercel’ga joylash” bo‘limidagi amallarni bajaring. API function’lar `api/` papkada, frontend build esa `dist/` papkada bo‘ladi.
- **Boshqa static hosting:** `npm run build` buyrug‘ini bajarib, `dist/` papkasini hosting’ga joylang. Bu faqat frontend bo‘ladi; `/api/*` so‘rovlarini Node API ishlayotgan serverga reverse proxy qilish kerak.
- **Node server:** `node server.js` buyrug‘ini Node.js 18+ muhitida ishga tushiring. Lokal so‘rovlar va mahsulotlar `data/` ichidagi JSON’da saqlanadi. Production uchun doimiy disk yoki ma’lumotlar bazasi ishlating.

### Vercel’ga joylash

1. Loyihani GitHub’ga joylang va Vercel’da **Add New → Project** orqali repository’ni import qiling. Framework **Vite**, build command `npm run build`, output directory `dist` bo‘lishi kerak (`vercel.json` bularni oldindan belgilaydi).
2. Deploy’dan oldin Vercel **Project → Settings → Environment Variables** bo‘limida quyidagilarni kiriting. Haqiqiy qiymatlarni `.env.example` yoki kodga yozmang:
   - `TELEGRAM_BOT_TOKEN` — BotFather’dan olingan **yangi, bekor qilinmagan token**.
   - `TELEGRAM_CHAT_ID` — buyurtmalar keladigan shaxsiy yoki guruh chat ID’si.
   - `TELEGRAM_WEBHOOK_SECRET` — o‘zingiz yaratgan maxfiy tasodifiy satr (1–256 belgi, lotin harflari/raqam/`_`/`-`).
   - `PUBLIC_SITE_URL` — production domen, masalan `https://mirnustroy.vercel.app`.
   - `VITE_TELEGRAM_BOT_USERNAME` — botning ochiq username’i, `@` belgisiz.
3. **Redeploy** qiling. Vercel Functions’da `/api/health`, `/api/products`, `/api/requests`, `/api/newsletter` va `/api/telegram-webhook` ishlaydi. `https://<domen>/api/health` ochib, `ok: true` va `telegramConfigured: true` qaytishini tekshiring.
4. Vercel loyihasi deploy bo‘lgach, webhook’ni bir marta sozlang. PowerShell token va webhook maxfiy kalitini so‘raganda kiriting, domenni o‘zingiznikiga almashtiring:

   ```powershell
   $env:TELEGRAM_BOT_TOKEN = Read-Host "BotFather token"
   $env:TELEGRAM_WEBHOOK_SECRET = Read-Host "Vercel'd sozlagan webhook secret"
   $site = "https://mirnustroy.vercel.app"
   $body = @{
     url = "$site/api/telegram-webhook"
     secret_token = $env:TELEGRAM_WEBHOOK_SECRET
     allowed_updates = @("message")
   } | ConvertTo-Json
   Invoke-RestMethod -Uri "https://api.telegram.org/bot$env:TELEGRAM_BOT_TOKEN/setWebhook" -Method Post -ContentType "application/json" -Body $body
   ```

   Javobda `ok: true` bo‘lishi kerak. Shundan so‘ng bot `/start`, `/help`, `/id`, `/catalog` va `/contact` buyruqlariga webhook orqali javob beradi. Tokenni PowerShell oynasidan boshqa joyga yubormang.
5. Saytni ochib, mahsulotni savatga qo‘shing → buyurtmani rasmiylashtiring → ism va telefonni yuboring. Buyurtma Vercel Function orqali Telegram chatiga yuboriladi. Xatolarni Vercel **Project → Deployments → Functions → Logs** ichidan ko‘ring.

**Vercel cheklovi:** serverless function’lar lokal `data/*.json` fayllarini saqlamaydi va `node server.js` kabi doimiy polling jarayonini ishlatmaydi. Buyurtmalar Telegram chatiga yuboriladi; `/admin.html` orqali mahsulot tahrirlash va saqlangan so‘rovlarni ko‘rish hozircha faqat lokal Node serverda ishlaydi. Vercel’da admin ishlashi uchun doimiy ma’lumotlar bazasini alohida ulash kerak. `.env.example` faqat o‘zgaruvchilar nomi va namunaviy qiymatlari; haqiqiy maxfiy ma’lumotlarni Vercel Environment Variables’da sozlang.

## O‘zgartiriladigan qismlar

- Brend nomi, logo, telefon, email, manzil, ish vaqti va ijtimoiy tarmoq havolalari: `src/App.jsx`
- Mahsulot va loyiha rasmlari: `src/App.jsx` ichidagi Unsplash URL’lari. Joylashtirishdan avval rasmlarni optimallashtiring va foydalanish huquqi sizda bo‘lgan tasvirlarga almashtiring.
- Ranglar, tipografika va responsive breakpoints: `src/App.css`, `src/index.css`
- Boshlang‘ich mahsulotlar va namunaviy narxlar: `src/App.jsx`, `server.js`. Jonli katalog admin panelda boshqariladi.
- Canonical/OG URL, strukturali ma’lumot, domen va sitemap: `index.html`, `public/robots.txt`, `public/sitemap.xml`
- Hisob-kitob taxminlari, USD konvertatsiya kursi, paket narxlari: `src/App.jsx`; real tarif va hududiy ishlab chiqarish ko‘rsatkichlari bilan tasdiqlang.

## Ishlab turgan qismlar va demo cheklovlari

- UZ/RU/EN til almashinuvi, UZS/USD ko‘rinishi, mavzu rejimi, katalog turi/qidiruvi, mahsulot tafsiloti, chop etib PDF sifatida saqlash mumkin bo‘lgan texnik varaq, so‘rov savatchasi, kalkulyator, FAQ, sharhlar, chatbot oynasi, cookie roziligi va kontakt/obuna formalar.
- Admin panel mahsulotlarni qo‘shish, tahrirlash, o‘chirish va kelgan so‘rovlarni ko‘rishni qo‘llaydi. Loyihalar, maqolalar, paketlar va mijoz fikrlari hozircha namunaviy statik kontent.
- Hisob-kitob dastlabki taxmin bo‘lib, tarif yoki ishlab chiqarish kafolati emas. To‘lov shlyuzi va xarita provayderi uchun almashtirilishi kerak bo‘lgan namuna havolalar berilgan.
- Grafik yengil CSS orqali chiziladi; alohida Chart.js yuklanmaydi. Mahsulot kartalaridagi rasmlar kechiktirib yuklanadi.
