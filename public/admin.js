const API = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:3001/api' : '/api'
const tokenKey = 'nur-solar-admin-token'
const loginView = document.querySelector('#login-view')
const dashboard = document.querySelector('#dashboard')
const loginForm = document.querySelector('#login-form')
const tokenInput = document.querySelector('#token')
const loginError = document.querySelector('#login-error')
const dashboardError = document.querySelector('#dashboard-error')
const logoutButton = document.querySelector('#logout')
const productForm = document.querySelector('#product-form')
let products = []

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem(tokenKey) || ''}`, ...options.headers },
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`)
  return result
}

function showDashboard() {
  loginView.hidden = true
  dashboard.hidden = false
  logoutButton.hidden = false
  dashboardError.textContent = ''
  refreshDashboard().catch((error) => { dashboardError.textContent = error.message })
}

async function refreshDashboard() {
  const [requests, currentProducts] = await Promise.all([api('/admin/requests'), api('/admin/products')])
  products = currentProducts
  document.querySelector('#request-count').textContent = requests.filter((request) => request.status === 'new').length
  const requestList = document.querySelector('#requests-list')
  requestList.replaceChildren(...requests.map((request) => {
    const row = document.createElement('tr')
    const date = new Date(request.createdAt).toLocaleString('uz-UZ')
    const cells = [date, request.name, `${request.phone}${request.email ? ` · ${request.email}` : ''}`, [request.message, ...(request.items || []).map((item) => `${item.name} × ${item.quantity}`)].filter(Boolean).join(' · ') || '—', request.status]
    cells.forEach((value) => {
      const cell = document.createElement('td')
      cell.textContent = value
      row.append(cell)
    })
    return row
  }))
  document.querySelector('#empty-requests').hidden = requests.length > 0
  renderProducts()
}

function renderProducts() {
  const list = document.querySelector('#products-list')
  list.replaceChildren(...products.map((product) => {
    const row = document.createElement('tr')
    const values = [product.name, product.kind, `${product.power} W`, `${new Intl.NumberFormat('uz-UZ').format(product.price)} so‘m`]
    values.forEach((value) => {
      const cell = document.createElement('td')
      cell.textContent = value
      row.append(cell)
    })
    const actions = document.createElement('td')
    const edit = document.createElement('button')
    edit.textContent = 'Tahrirlash'
    edit.addEventListener('click', () => editProduct(product))
    const remove = document.createElement('button')
    remove.className = 'delete'
    remove.textContent = 'O‘chirish'
    remove.addEventListener('click', () => deleteProduct(product.id))
    actions.append(edit, remove)
    row.append(actions)
    return row
  }))
}

function editProduct(product) {
  productForm.hidden = false
  Object.entries(product).forEach(([key, value]) => {
    const field = productForm.elements.namedItem(key)
    if (field) field.value = value
  })
  productForm.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

async function deleteProduct(id) {
  if (!window.confirm('Mahsulotni o‘chirishni tasdiqlaysizmi?')) return
  try {
    await api(`/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
    await refreshDashboard()
  } catch (error) {
    dashboardError.textContent = error.message
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  sessionStorage.setItem(tokenKey, tokenInput.value)
  try {
    await api('/admin/products')
    loginError.textContent = ''
    showDashboard()
  } catch (error) {
    sessionStorage.removeItem(tokenKey)
    loginError.textContent = error.message || 'Token noto‘g‘ri yoki API server ishlamayapti.'
  }
})

logoutButton.addEventListener('click', () => {
  sessionStorage.removeItem(tokenKey)
  dashboard.hidden = true
  loginView.hidden = false
  logoutButton.hidden = true
  tokenInput.value = ''
})

document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab))
  document.querySelector('#requests-panel').hidden = tab.dataset.tab !== 'requests'
  document.querySelector('#products-panel').hidden = tab.dataset.tab !== 'products'
}))

document.querySelector('#new-product').addEventListener('click', () => {
  productForm.reset()
  productForm.elements.namedItem('id').value = ''
  productForm.hidden = false
})
document.querySelector('#cancel-product').addEventListener('click', () => { productForm.hidden = true })
document.querySelector('#refresh').addEventListener('click', () => refreshDashboard().catch((error) => { dashboardError.textContent = error.message }))
productForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = Object.fromEntries(new FormData(productForm))
  const id = form.id
  delete form.id
  for (const key of ['power', 'efficiency', 'warranty', 'price']) form[key] = Number(form[key])
  try {
    await api(id ? `/admin/products/${encodeURIComponent(id)}` : '/admin/products', { method: id ? 'PUT' : 'POST', body: JSON.stringify(form) })
    productForm.hidden = true
    await refreshDashboard()
    dashboardError.textContent = ''
  } catch (error) {
    dashboardError.textContent = error.message
  }
})

if (sessionStorage.getItem(tokenKey)) showDashboard()
