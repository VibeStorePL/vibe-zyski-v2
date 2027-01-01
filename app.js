// === KONFIGURACJA SUPABASE (Wklej swoje dane z Project Settings -> API) ===
const SUPABASE_URL = 'https://irhbsnqpmpdjcduvvdfb.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_V8RnJc2RnZorV4LhLx64JA_cCjHCddZ';
const APP_VERSION = 1;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elementy DOM
const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const authError = document.getElementById('auth-error');
const userEmailEl = document.getElementById('user-email');
const btnLogout = document.getElementById('btn-logout');
const btnRefresh = document.getElementById('btn-refresh');
const txForm = document.getElementById('tx-form');
const txList = document.getElementById('tx-list');
const updateBanner = document.getElementById('update-banner');
const btnReload = document.getElementById('btn-reload');

const statIncome = document.getElementById('stat-income');
const statExpense = document.getElementById('stat-expense');
const statProfit = document.getElementById('stat-profit');
const statSplit = document.getElementById('stat-split');

// Domyślna data = dzisiaj
document.getElementById('tx-date').valueAsDate = new Date();

function formatPLN(val) {
  return Number(val || 0).toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' zł';
}

// Sprawdzanie nowej wersji aplikacji z version.json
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

// Logowanie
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

// Wylogowanie
btnLogout.addEventListener('click', async () => {
  await sb.auth.signOut();
});

// Reakcja na zmianę sesji
sb.auth.onAuthStateChange((_event, session) => {
  if (session?.user) {
    authView.classList.add('hidden');
    appView.classList.remove('hidden');
    userEmailEl.textContent = session.user.email;
    loadTransactions();
  } else {
    appView.classList.add('hidden');
    authView.classList.remove('hidden');
  }
});

// Pobieranie wpisów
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
    txList.innerHTML = '<p class="empty-text">Brak wpisów. Dodaj pierwszy powyżej.</p>';
  } else {
    txList.innerHTML = '';
    data.forEach((tx) => {
      const amt = Number(tx.amount);
      if (tx.type === 'income') income += amt;
      else expense += amt;

      const item = document.createElement('div');
      item.className = 'tx-item';
      const sign = tx.type === 'income' ? '+' : '-';
      item.innerHTML = `
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(tx.title)}</div>
          <div class="tx-meta">${tx.date}${tx.category ? ' · ' + escapeHtml(tx.category) : ''}${tx.created_by_email ? ' · ' + escapeHtml(tx.created_by_email) : ''}</div>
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

// Dodawanie wpisu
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

// Usuwanie wpisu
async function deleteTransaction(id) {
  if (!confirm('Usunąć ten wpis?')) return;
  const { error } = await sb.from('transactions').delete().eq('id', id);
  if (error) {
    alert('Błąd usuwania: ' + error.message);
    return;
  }
  loadTransactions();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

btnRefresh.addEventListener('click', () => {
  loadTransactions();
  checkUpdate();
});

checkUpdate();
