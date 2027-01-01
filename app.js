// === KONFIGURACJA SUPABASE ===
const SUPABASE_URL = 'https://irhbsnqpmpdjcduvvdfb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_V8RnJc2RnZorV4LhLx64JA_cCjHCddZ';
const APP_VERSION = 4;

// Mapowanie maila na imię wyświetlane przy sprzedaży
const USER_NAMES = {
  'knaporasklep@gmail.com': 'Kacper',
  'helikopter1728@gmail.com': 'Grzegorz'
};

function getDisplayName(email) {
  if (!email) return 'Nieznany';
  const lower = email.toLowerCase();
  if (USER_NAMES[lower]) return USER_NAMES[lower];
  if (lower.includes('grzegorz')) return 'Grzegorz';
  return email.split('@')[0];
}

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elementy DOM
const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const authError = document.getElementById('auth-error');
const userEmailEl = document.getElementById('user-email');
const btnLogout = document.getElementById('btn-logout');
const btnRefresh = document.getElementById('btn-refresh');
const updateBanner = document.getElementById('update-banner');
const btnReload = document.getElementById('btn-reload');

// Statystyki
const statIncome = document.getElementById('stat-income');
const statExpense = document.getElementById('stat-expense');
const statProfit = document.getElementById('stat-profit');
const statSplit = document.getElementById('stat-split');

// Produkty i sprzedaż
const btnToggleProductForm = document.getElementById('btn-toggle-product-form');
const productForm = document.getElementById('product-form');
const productList = document.getElementById('product-list');
const prodImageInput = document.getElementById('prod-image');
const btnSaveProduct = document.getElementById('btn-save-product');

const saleForm = document.getElementById('sale-form');
const saleProductSelect = document.getElementById('sale-product');
const saleCostInput = document.getElementById('sale-cost');
const salePriceInput = document.getElementById('sale-price');
const salePlatformSelect = document.getElementById('sale-platform');
const saleDateInput = document.getElementById('sale-date');
const salePreview = document.getElementById('sale-preview');

// Ręczny wpis i historia
const txForm = document.getElementById('tx-form');
const txList = document.getElementById('tx-list');

let productsCache = [];

// Domyślne daty = dzisiaj
document.getElementById('tx-date').valueAsDate = new Date();
saleDateInput.valueAsDate = new Date();

function formatPLN(val) {
  return Number(val || 0).toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' zł';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Sprawdzanie wersji
async function checkUpdate() {
  try {
    const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.version && Number(data.version) > APP_VERSION) {
      updateBanner.classList.remove('hidden');
    }
  } catch (_) {}
}

btnReload.addEventListener('click', () => {
  window.location.reload(true);
});

// Logowanie / wylogowanie
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.textContent = '';
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    authError.textContent = 'Błąd logowania: ' + error.message;
  }
});

btnLogout.addEventListener('click', async () => {
  await sb.auth.signOut();
});

sb.auth.onAuthStateChange((_event, session) => {
  if (session?.user) {
    authView.classList.add('hidden');
    appView.classList.remove('hidden');
    userEmailEl.textContent = getDisplayName(session.user.email);
    loadProducts();
    loadTransactions();
  } else {
    appView.classList.add('hidden');
    authView.classList.remove('hidden');
  }
});

// === PRODUKTY (LISTA RZECZY W SPRZEDAŻY) ===
btnToggleProductForm.addEventListener('click', () => {
  productForm.classList.toggle('hidden');
});

async function uploadProductImage(file, userId) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await sb.storage
    .from('product-images')
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (error) throw error;

  const { data } = sb.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

async function loadProducts() {
  const { data, error } = await sb
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    productList.innerHTML = `<p class="error-text">Błąd produktów: ${error.message}</p>`;
    return;
  }

  productsCache = data || [];

  saleProductSelect.innerHTML = '<option value="">— Wybierz produkt z listy —</option>';
  productsCache.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.name} (koszt: ${formatPLN(p.cost_price)})`;
    saleProductSelect.appendChild(opt);
  });

  if (productsCache.length === 0) {
    productList.innerHTML = '<p class="empty-text">Brak produktów na liście. Kliknij „+ Dodaj produkt”.</p>';
    return;
  }

  productList.innerHTML = '';
  productsCache.forEach((p) => {
    const item = document.createElement('div');
    item.className = 'tx-item';
    const thumbHtml = p.image_url
      ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" class="product-thumb" loading="lazy" />`
      : `<div class="product-thumb-placeholder">Brak foto</div>`;

    item.innerHTML = `
      <div class="product-left">
        ${thumbHtml}
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(p.name)}</div>
          <div class="tx-meta">Koszt: ${formatPLN(p.cost_price)}${p.default_platform ? ' · ' + escapeHtml(p.default_platform) : ''} · Dodał: ${escapeHtml(getDisplayName(p.created_by_email))}</div>
        </div>
      </div>
      <div class="tx-right">
        <button class="btn-del" title="Usuń produkt" data-id="${p.id}">✕</button>
      </div>
    `;
    item.querySelector('.btn-del').addEventListener('click', () => deleteProduct(p));
    productList.appendChild(item);
  });
}

saleProductSelect.addEventListener('change', () => {
  const prod = productsCache.find((p) => p.id === saleProductSelect.value);
  if (prod) {
    saleCostInput.value = prod.cost_price;
    if (prod.default_platform) salePlatformSelect.value = prod.default_platform;
  }
  updateSalePreview();
});

function updateSalePreview() {
  const cost = parseFloat(saleCostInput.value) || 0;
  const price = parseFloat(salePriceInput.value) || 0;
  const profit = price - cost;
  salePreview.textContent = `Zysk z tej sprzedaży: ${formatPLN(profit)}`;
}

saleCostInput.addEventListener('input', updateSalePreview);
salePriceInput.addEventListener('input', updateSalePreview);

productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: userData } = await sb.auth.getUser();
  const user = userData?.user;
  if (!user) return;

  btnSaveProduct.disabled = true;
  btnSaveProduct.textContent = 'Zapisywanie...';

  try {
    let imageUrl = null;
    const file = prodImageInput.files?.[0];
    if (file) {
      imageUrl = await uploadProductImage(file, user.id);
    }

    const payload = {
      name: document.getElementById('prod-name').value.trim(),
      cost_price: parseFloat(document.getElementById('prod-cost').value),
      default_platform: document.getElementById('prod-platform').value,
      image_url: imageUrl,
      created_by: user.id,
      created_by_email: user.email
    };

    const { error } = await sb.from('products').insert([payload]);
    if (error) {
      alert('Błąd zapisu produktu: ' + error.message);
      return;
    }

    document.getElementById('prod-name').value = '';
    document.getElementById('prod-cost').value = '';
    prodImageInput.value = '';
    productForm.classList.add('hidden');
    loadProducts();
  } catch (err) {
    alert('Błąd przesyłania zdjęcia: ' + (err.message || err));
  } finally {
    btnSaveProduct.disabled = false;
    btnSaveProduct.textContent = 'Zapisz na listę';
  }
});

async function deleteProduct(product) {
  if (!confirm('Usunąć ten produkt z listy?')) return;

  if (product.image_url) {
    const marker = '/object/public/product-images/';
    const idx = product.image_url.indexOf(marker);
    if (idx !== -1) {
      const storagePath = decodeURIComponent(product.image_url.slice(idx + marker.length));
      await sb.storage.from('product-images').remove([storagePath]);
    }
  }

  const { error } = await sb.from('products').delete().eq('id', product.id);
  if (error) {
    alert('Błąd usuwania produktu: ' + error.message);
    return;
  }
  loadProducts();
}

// === SZYBKA SPRZEDAŻ ===
saleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: userData } = await sb.auth.getUser();
  const user = userData?.user;
  if (!user) return;

  const prod = productsCache.find((p) => p.id === saleProductSelect.value);
  if (!prod) {
    alert('Wybierz produkt z listy.');
    return;
  }

  const cost = parseFloat(saleCostInput.value) || 0;
  const price = parseFloat(salePriceInput.value);
  const platform = salePlatformSelect.value;
  const date = saleDateInput.value;

  const rows = [];
  if (cost > 0) {
    rows.push({
      type: 'expense',
      amount: cost,
      title: `Koszt: ${prod.name}`,
      category: platform,
      date,
      created_by: user.id,
      created_by_email: user.email
    });
  }

  rows.push({
    type: 'income',
    amount: price,
    title: `Sprzedaż: ${prod.name}`,
    category: platform,
    date,
    created_by: user.id,
    created_by_email: user.email
  });

  const { error } = await sb.from('transactions').insert(rows);
  if (error) {
    alert('Nie udało się zapisać sprzedaży: ' + error.message);
    return;
  }

  saleProductSelect.value = '';
  saleCostInput.value = '';
  salePriceInput.value = '';
  updateSalePreview();
  loadTransactions();
});

// === HISTORIA I RĘCZNE WPISY ===
async function loadTransactions() {
  txList.innerHTML = '<p class="empty-text">Ładowanie...</p>';
  const { data, error } = await sb
    .from('transactions')
    .select('*')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    txList.innerHTML = `<p class="error-text">Błąd bazy: ${error.message}</p>`;
    return;
  }

  let income = 0;
  let expense = 0;

  if (!data || data.length === 0) {
    txList.innerHTML = '<p class="empty-text">Brak wpisów. Dodaj pierwszą sprzedaż powyżej.</p>';
  } else {
    txList.innerHTML = '';
    data.forEach((tx) => {
      const amt = Number(tx.amount);
      if (tx.type === 'income') income += amt;
      else expense += amt;

      const who = getDisplayName(tx.created_by_email);
      const item = document.createElement('div');
      item.className = 'tx-item';
      const sign = tx.type === 'income' ? '+' : '-';
      item.innerHTML = `
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(tx.title)}</div>
          <div class="tx-meta">${tx.date}${tx.category ? ' · ' + escapeHtml(tx.category) : ''} · ${tx.type === 'income' ? 'Sprzedał' : 'Dodał'}: ${escapeHtml(who)}</div>
        </div>
        <div class="tx-right">
          <span class="tx-amount ${tx.type}">${sign}${formatPLN(amt)}</span>
          <button class="btn-del" title="Usuń" data-id="${tx.id}">✕</button>
        </div>
      `;
      item.querySelector('.btn-del').addEventListener('click', () => deleteTransaction(tx.id));
      txList.appendChild(item);
    });
  }

  const profit = income - expense;
  statIncome.textContent = formatPLN(income);
  statExpense.textContent = formatPLN(expense);
  statProfit.textContent = formatPLN(profit);
  statSplit.textContent = formatPLN(profit / 2);
}

txForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: userData } = await sb.auth.getUser();
  const user = userData?.user;
  if (!user) return;

  const payload = {
    type: document.getElementById('tx-type').value,
    amount: parseFloat(document.getElementById('tx-amount').value),
    title: document.getElementById('tx-title').value.trim(),
    category: document.getElementById('tx-category').value.trim() || null,
    date: document.getElementById('tx-date').value,
    created_by: user.id,
    created_by_email: user.email
  };

  const { error } = await sb.from('transactions').insert([payload]);
  if (error) {
    alert('Nie udało się zapisać: ' + error.message);
    return;
  }

  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-title').value = '';
  document.getElementById('tx-category').value = '';
  loadTransactions();
});

async function deleteTransaction(id) {
  if (!confirm('Usunąć ten wpis?')) return;
  const { error } = await sb.from('transactions').delete().eq('id', id);
  if (error) {
    alert('Błąd usuwania: ' + error.message);
    return;
  }
  loadTransactions();
}

btnRefresh.addEventListener('click', () => {
  loadProducts();
  loadTransactions();
  checkUpdate();
});

checkUpdate();
