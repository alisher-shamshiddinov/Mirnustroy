const params = new URLSearchParams(location.search)
const values = {
  name: params.get('name') || 'Quyosh energiyasi uskunasi',
  brand: params.get('brand') || 'Mirnustroy',
  power: params.get('power') || '—',
  efficiency: params.get('efficiency') || '—',
  warranty: params.get('warranty') || '—',
  price: params.get('price') || '—',
}
Object.entries(values).forEach(([key, value]) => { document.querySelector(`#${key}`).textContent = value })
document.querySelector('#print').addEventListener('click', () => window.print())
