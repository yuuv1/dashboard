(function () {
  'use strict';

  const Core = window.FinanceCore;
  const Store = window.FinanceStorage;
  const LEGACY_BRIDGE_KEY = 'edgeprint-money-migration-v1';
  const MONTH_PREF_KEY = 'controle-financeiro:month';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];

  let transactions = [];
  let selectedMonth = Core.currentMonth();
  let deferredInstallPrompt = null;
  let toastTimer = null;

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'fin_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function maskBRL(value) {
    const v = String(value == null ? '' : value).replace(/\D/g, '');
    if (!v) return '';
    const cents = Number(v);
    const reais = (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return 'R$ ' + reais;
  }

  function formatDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return 'Data não informada';
    const [year, month, day] = date.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
      .format(new Date(year, month - 1, day)).replace('.', '');
  }

  function formatDateShort(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return '';
    const d = new Date(date + 'T00:00:00');
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(d);
  }

  function groupByDay(entries) {
    const groups = new Map();
    const today = Core.localDateISO();
    const yesterday = new Date(Date.now() - 86400000);
    const yesterdayISO = yesterday.toISOString().slice(0, 10);
    for (const entry of entries) {
      const key = entry.date === today ? 'Hoje' : entry.date === yesterdayISO ? 'Ontem' : formatDateShort(entry.date);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    }
    return [...groups.entries()];
  }

  function toast(message, isError) {
    const region = $('#toast-region');
    if (!region) return;
    region.innerHTML = `<div class="toast${isError ? ' error' : ''}">${escapeHTML(message)}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { region.innerHTML = ''; }, 3600);
  }

  function safeReadJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); }
    catch (_) { return null; }
  }

  function collectLegacyEntries() {
    const byId = new Map();
    const bridge = safeReadJSON(LEGACY_BRIDGE_KEY);
    const ecState = safeReadJSON('ec7');
    const sources = [
      bridge && Array.isArray(bridge.entries) ? bridge.entries : [],
      ecState && ecState.money && Array.isArray(ecState.money.entries) ? ecState.money.entries : []
    ];
    for (const source of sources) {
      source.forEach((entry, index) => {
        if (!entry || typeof entry !== 'object') return;
        const legacyId = String(entry.id != null ? entry.id : index);
        byId.set(legacyId, entry);
      });
    }
    return { byId, ecState };
  }

  async function importLegacyEntries() {
    const { byId, ecState } = collectLegacyEntries();
    const legacy = [];
    for (const [legacyId, old] of byId.entries()) {
      const amount = Number(old.value);
      const amountCents = Math.round(amount * 100);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(old.date || '')) ? String(old.date) : Core.localDateISO();
      const normalized = Core.normalizeTransaction({
        id: 'legacy-' + legacyId,
        type: old.kind === 'in' ? 'income' : 'expense',
        amountCents,
        description: String(old.desc || old.description || 'Lançamento importado').trim(),
        category: old.category || 'Outros',
        paymentMethod: 'Não informado',
        date,
        createdAt: old.createdAt || new Date().toISOString(),
        updatedAt: old.createdAt || new Date().toISOString()
      });
      if (normalized) legacy.push(normalized);
    }

    if (legacy.length) await Store.putMany(legacy);

    /* A ponte é temporária. Depois da cópia validada, o EdgeControl guarda só
       seus próprios dados; o financeiro passa a usar exclusivamente o IndexedDB
       controle-financeiro-v1. */
    if (ecState && ecState.money) {
      try {
        delete ecState.money;
        localStorage.setItem('ec7', JSON.stringify(ecState));
      } catch (_) { /* não bloquear o app se o armazenamento legado estiver cheio */ }
    }
    try { localStorage.removeItem(LEGACY_BRIDGE_KEY); } catch (_) {}
    return legacy.length;
  }

  function allCategories() {
    const values = new Set([...Core.EXPENSE_CATEGORIES, ...Core.INCOME_CATEGORIES]);
    transactions.forEach(entry => values.add(entry.category));
    return [...values].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function setView(view) {
    const selected = view === 'statement' ? 'statement' : 'overview';
    $('#view-overview').hidden = selected !== 'overview';
    $('#view-statement').hidden = selected !== 'statement';
    $('#topbar-page-title').textContent = selected === 'overview' ? 'Visão geral' : 'Extrato';
    $$('[data-view]').forEach(button => {
      const active = button.dataset.view === selected;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (selected === 'statement') renderStatement();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderSummary() {
    const summary = Core.summarizeMonth(transactions, selectedMonth);
    $('#month-income').textContent = Core.formatBRL(summary.incomeCents);
    $('#month-expenses').textContent = Core.formatBRL(summary.expenseCents);
    $('#month-balance').textContent = Core.formatBRL(summary.balanceCents);
    $('#month-balance').classList.toggle('income-text', summary.balanceCents > 0);
    $('#month-balance').classList.toggle('expense-text', summary.balanceCents < 0);
    $('#balance-hint').textContent = summary.balanceCents < 0
      ? 'As saídas superaram as entradas'
      : summary.balanceCents > 0 ? 'Entradas menos saídas' : 'Entradas e saídas do mês';
    $('#category-period').textContent = Core.formatMonth(selectedMonth);
    renderCategoryChart();
    renderRecent();
  }

  function renderCategoryChart() {
    const chart = $('#category-chart');
    const rows = Core.expensesByCategory(transactions, selectedMonth);
    if (!rows.length) {
      chart.innerHTML = '<div class="chart-empty"><span aria-hidden="true">▥</span><strong>Nenhuma saída neste mês</strong><small>Quando você registrar uma despesa, a distribuição por categoria aparecerá aqui.</small></div>';
      return;
    }
    const total = rows.reduce((sum, row) => sum + row.amountCents, 0);
    chart.innerHTML = rows.map(row => {
      const percent = total ? Math.max(3, Math.round(row.amountCents / total * 100)) : 0;
      return `<div class="category-row">
        <span class="category-name" title="${escapeHTML(row.category)}">${escapeHTML(row.category)}</span>
        <span class="category-track" role="img" aria-label="${percent}% das saídas"><span class="category-bar" style="display:block;width:${percent}%"></span></span>
        <span class="category-amount">${Core.formatBRL(row.amountCents)}</span>
      </div>`;
    }).join('');
  }

  function transactionRow(entry, statement) {
    const isIncome = entry.type === 'income';
    const sign = isIncome ? '+' : '−';
    const kindClass = isIncome ? 'income' : 'expense';
    const symbol = isIncome ? '↙' : '↗';
    const description = escapeHTML(entry.description);
    const category = escapeHTML(entry.category);
    const date = escapeHTML(formatDate(entry.date));
    const payment = escapeHTML(entry.paymentMethod || 'Não informado');
    return `<article class="transaction-row${statement ? ' statement-row' : ''}">
      <span class="transaction-glyph ${kindClass}" aria-hidden="true">${symbol}</span>
      <div class="transaction-main">
        <div class="transaction-description" title="${description}">${description}</div>
        <div class="transaction-meta">${category} · ${date}</div>
      </div>
      ${statement ? `<div class="transaction-detail"><span class="transaction-method">${payment}</span><span class="transaction-amount ${kindClass}">${sign} ${Core.formatBRL(entry.amountCents)}</span></div>` : `<span class="transaction-date">${date}</span><span class="transaction-amount ${kindClass}">${sign} ${Core.formatBRL(entry.amountCents)}</span>`}
      ${statement ? `<div class="transaction-actions">
        <button class="row-action" type="button" data-edit="${escapeHTML(entry.id)}" aria-label="Editar ${description}" title="Editar">✎</button>
        <button class="row-action delete" type="button" data-delete="${escapeHTML(entry.id)}" aria-label="Excluir ${description}" title="Excluir">×</button>
      </div>` : ''}
    </article>`;
  }

  function renderRecent() {
    const box = $('#recent-list');
    const recent = Core.filterTransactions(transactions, { month: selectedMonth }).slice(0, 5);
    if (!recent.length) {
      box.innerHTML = '<div class="recent-empty"><strong>Seu mês começa aqui</strong><p>Adicione uma entrada ou saída para acompanhar seu saldo.</p></div>';
      return;
    }
    box.innerHTML = recent.map(entry => transactionRow(entry, false)).join('');
  }

  function renderFilterOptions() {
    const categorySelect = $('#category-filter');
    const selectedCategory = categorySelect.value || 'all';
    categorySelect.innerHTML = '<option value="all">Todas as categorias</option>' + allCategories()
      .map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
    if ([...categorySelect.options].some(option => option.value === selectedCategory)) categorySelect.value = selectedCategory;

    const monthSelect = $('#statement-month-filter');
    const selected = monthSelect.value || 'all';
    const months = [...new Set(transactions.map(entry => String(entry.date).slice(0, 7)))].sort().reverse();
    monthSelect.innerHTML = '<option value="all">Todos os meses</option>' + months
      .map(month => `<option value="${escapeHTML(month)}">${escapeHTML(Core.formatMonth(month))}</option>`).join('');
    if ([...monthSelect.options].some(option => option.value === selected)) monthSelect.value = selected;
  }

  function renderStatement() {
    renderFilterOptions();
    const filters = {
      query: $('#search-input').value,
      type: $('#type-filter').value,
      category: $('#category-filter').value,
      month: $('#statement-month-filter').value
    };
    const list = Core.filterTransactions(transactions, filters);
    const box = $('#statement-list');
    const count = list.length;
    const net = list.reduce((value, entry) => value + (entry.type === 'income' ? entry.amountCents : -entry.amountCents), 0);
    $('#statement-summary').innerHTML = `<span><strong>${count}</strong> ${count === 1 ? 'movimentação' : 'movimentações'}</span><span>Resultado filtrado: <strong>${Core.formatBRL(net)}</strong></span>`;
    if (!count) {
      box.innerHTML = `<div class="statement-empty"><strong>${transactions.length ? 'Nenhum resultado encontrado' : 'Ainda não há lançamentos'}</strong><p>${transactions.length ? 'Tente mudar a busca ou os filtros selecionados.' : 'Use “Novo lançamento” para registrar sua primeira movimentação.'}</p></div>`;
      return;
    }
    const groups = groupByDay(list);
    box.innerHTML = groups.map(([day, entries]) => {
      const rows = entries.map(entry => transactionRow(entry, true)).join('');
      return `<div class="day-group"><div class="day-label">${day}</div>${rows}</div>`;
    }).join('');
  }

  function setTransactionType(type, preferredCategory) {
    const normalizedType = type === 'income' ? 'income' : 'expense';
    const radio = $(`input[name="transaction-type"][value="${normalizedType}"]`);
    if (radio) radio.checked = true;
    $$('[data-type-option]').forEach(label => label.classList.toggle('selected', label.dataset.typeOption === normalizedType));
    const categories = normalizedType === 'income' ? Core.INCOME_CATEGORIES : Core.EXPENSE_CATEGORIES;
    const current = preferredCategory || $('#category-input').value;
    const options = [...categories];
    if (current && !options.includes(current)) options.push(current);
    $('#category-input').innerHTML = options.map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
    if (current && options.includes(current)) $('#category-input').value = current;
    $('#amount-input').setAttribute('aria-label', normalizedType === 'income' ? 'Valor da entrada em reais' : 'Valor da saída em reais');
  }

  function clearErrors() {
    $$('.field-error').forEach(field => { field.textContent = ''; });
    $$('.form-field input, .form-field select').forEach(field => field.removeAttribute('aria-invalid'));
  }

  function showErrors(errors) {
    clearErrors();
    for (const [name, message] of Object.entries(errors)) {
      const error = $(`[data-error-for="${name}"]`);
      const field = name === 'type' ? null : $('#' + ({ amountCents: 'amount-input', paymentMethod: 'payment-input' }[name] || name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()) + '-input'));
      if (error) error.textContent = message;
      if (field) field.setAttribute('aria-invalid', 'true');
    }
  }

  function openNewTransaction() {
    const form = $('#transaction-form');
    form.reset();
    clearErrors();
    $('#transaction-id').value = '';
    $('#dialog-title').textContent = 'Novo lançamento';
    $('#save-button').textContent = 'Salvar lançamento';
    $('#date-input').value = Core.localDateISO();
    $('#payment-input').value = 'Pix';
    setTransactionType('expense', 'Alimentação');
    openDialog();
    setTimeout(() => $('#amount-input').focus(), 80);
  }

  function openEditTransaction(id) {
    const entry = transactions.find(item => item.id === id);
    if (!entry) return;
    clearErrors();
    $('#transaction-id').value = entry.id;
    $('#dialog-title').textContent = 'Editar lançamento';
    $('#save-button').textContent = 'Salvar alterações';
    $('#amount-input').value = (entry.amountCents / 100).toFixed(2).replace('.', ',');
    $('#description-input').value = entry.description;
    $('#date-input').value = entry.date;
    $('#payment-input').value = Core.PAYMENT_METHODS.includes(entry.paymentMethod) ? entry.paymentMethod : 'Pix';
    setTransactionType(entry.type, entry.category);
    openDialog();
  }

  function openDialog() {
    const dialog = $('#transaction-dialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeDialog() {
    const dialog = $('#transaction-dialog');
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  async function saveTransaction(event) {
    event.preventDefault();
    clearErrors();
    const type = $('input[name="transaction-type"]:checked').value;
    const amountCents = Core.parseAmountToCents($('#amount-input').value);
    const id = $('#transaction-id').value || newId();
    const previous = transactions.find(entry => entry.id === id);
    const draft = {
      id,
      type,
      amountCents,
      description: $('#description-input').value.trim(),
      category: $('#category-input').value,
      paymentMethod: $('#payment-input').value,
      date: $('#date-input').value,
      createdAt: previous ? previous.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const errors = Core.validateDraft(draft);
    if (Object.keys(errors).length) {
      showErrors(errors);
      const first = Object.keys(errors)[0];
      const focusId = { amountCents: 'amount-input', paymentMethod: 'payment-input' }[first] || first.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()) + '-input';
      if ($('#' + focusId)) $('#' + focusId).focus();
      return;
    }
    const normalized = Core.normalizeTransaction(draft);
    try {
      await Store.put(normalized);
      await reloadTransactions();
      closeDialog();
      toast(previous ? 'Lançamento atualizado.' : 'Lançamento salvo.');
    } catch (error) {
      toast(error.message || 'Não foi possível salvar o lançamento.', true);
    }
  }

  async function deleteTransaction(id) {
    const entry = transactions.find(item => item.id === id);
    if (!entry) return;
    if (!window.confirm(`Excluir “${entry.description}”? Essa ação não pode ser desfeita.`)) return;
    try {
      await Store.remove(id);
      await reloadTransactions();
      toast('Lançamento excluído.');
    } catch (error) {
      toast(error.message || 'Não foi possível excluir o lançamento.', true);
    }
  }

  function refreshMonth() {
    const input = $('#month-picker');
    if (!/^\d{4}-\d{2}$/.test(input.value)) input.value = Core.currentMonth();
    selectedMonth = input.value;
    try { localStorage.setItem(MONTH_PREF_KEY, selectedMonth); } catch (_) {}
    renderSummary();
  }

  function changeMonth(offset) {
    const [year, month] = selectedMonth.split('-').map(Number);
    const date = new Date(year, month - 1 + offset, 1);
    $('#month-picker').value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    refreshMonth();
  }

  async function reloadTransactions() {
    transactions = (await Store.getAll()).map(Core.normalizeTransaction).filter(Boolean);
    renderSummary();
    renderStatement();
  }

  function initNavigation() {
    $$('[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
    $$('[data-open-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.openView)));
  }

  function initEvents() {
    initNavigation();
    $('#top-add').addEventListener('click', openNewTransaction);
    $('#statement-add').addEventListener('click', openNewTransaction);
    $('#mobile-add').addEventListener('click', openNewTransaction);
    $('#fab').addEventListener('click', openNewTransaction);
    $('#month-picker').addEventListener('change', refreshMonth);
    $('#month-previous').addEventListener('click', () => changeMonth(-1));
    $('#month-next').addEventListener('click', () => changeMonth(1));
    $('#transaction-form').addEventListener('submit', saveTransaction);
    $('#amount-input').addEventListener('input', event => {
      const raw = event.target.value;
      const digits = raw.replace(/\D/g, '');
      if (!digits) { event.target.value = ''; return; }
      const masked = maskBRL(digits);
      event.target.value = masked;
      const error = $('[data-error-for="amountCents"]');
      if (error) error.textContent = '';
      event.target.removeAttribute('aria-invalid');
    });
    $('#dialog-close').addEventListener('click', closeDialog);
    $('#cancel-button').addEventListener('click', closeDialog);
    $$('input[name="transaction-type"]').forEach(radio => radio.addEventListener('change', event => setTransactionType(event.target.value)));
    ['search-input', 'type-filter', 'category-filter', 'statement-month-filter'].forEach(id => {
      const element = $('#' + id);
      element.addEventListener(element.tagName === 'INPUT' ? 'input' : 'change', renderStatement);
    });
    $('#statement-list').addEventListener('click', event => {
      const edit = event.target.closest('[data-edit]');
      const remove = event.target.closest('[data-delete]');
      if (edit) openEditTransaction(edit.dataset.edit);
      else if (remove) deleteTransaction(remove.dataset.delete);
    });
    $('#transaction-form').addEventListener('input', event => {
      const field = event.target.closest('input, select');
      if (!field) return;
      field.removeAttribute('aria-invalid');
      const errorName = field.id === 'amount-input' ? 'amountCents'
        : field.id === 'payment-input' ? 'paymentMethod'
          : field.id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()).replace(/-input$/, '');
      const error = $(`[data-error-for="${errorName}"]`);
      if (error) error.textContent = '';
    });
    document.addEventListener('keydown', event => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        event.preventDefault();
        setView('statement');
        $('#search-input').focus();
      }
      if (event.key === 'Escape' && $('#transaction-dialog').open) closeDialog();
    });
    $('#install-button').addEventListener('click', installApp);
  }

  async function installApp() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const result = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (result && result.outcome === 'accepted') toast('Controle Financeiro instalado.');
      return;
    }
    toast('Para instalar, use o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”.');
  }

  function isInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function initPWA() {
    const installButton = $('#install-button');
    installButton.hidden = isInstalled();
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      deferredInstallPrompt = event;
      installButton.hidden = isInstalled();
    });
    window.addEventListener('appinstalled', () => {
      installButton.hidden = true;
      toast('Controle Financeiro instalado.');
    });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
        .catch(error => console.warn('Service worker do financeiro:', error));
    }
  }

  async function init() {
    try {
      await Store.openDatabase();
      const imported = await importLegacyEntries();
      try {
        const savedMonth = localStorage.getItem(MONTH_PREF_KEY);
        if (/^\d{4}-\d{2}$/.test(savedMonth || '')) selectedMonth = savedMonth;
      } catch (_) {}
      $('#month-picker').value = selectedMonth;
      await reloadTransactions();
      initEvents();
      initPWA();
      if (location.hash === '#novo-lancamento') {
        history.replaceState(null, '', location.pathname + location.search);
        openNewTransaction();
      }
      if (imported) toast(`${imported} lançamento${imported === 1 ? '' : 's'} antigo${imported === 1 ? '' : 's'} transferido${imported === 1 ? '' : 's'} para o financeiro.`);
    } catch (error) {
      console.error('Falha ao iniciar Controle Financeiro:', error);
      toast(error.message || 'Não foi possível abrir o armazenamento local.', true);
    }
  }

  document.addEventListener('DOMContentLoaded', init, { once: true });
})();
