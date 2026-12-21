(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FinanceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EXPENSE_CATEGORIES = ['Alimentação', 'Transporte', 'Moradia', 'Lazer', 'Saúde', 'Outros'];
  const INCOME_CATEGORIES = ['Salário', 'Outros'];
  const PAYMENT_METHODS = ['Pix', 'Crédito', 'Débito', 'Dinheiro'];

  function localDateISO(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function currentMonth(date) {
    return localDateISO(date).slice(0, 7);
  }

  function formatMonth(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return '';
    const [year, m] = month.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
      .format(new Date(year, m - 1, 1));
  }

  function parseAmountToCents(input) {
    let value = String(input == null ? '' : input).trim().replace(/[R$\s]/gi, '');
    if (!value) return 0;
    if (value.includes(',')) {
      value = value.replace(/\./g, '').replace(',', '.');
    } else if ((value.match(/\./g) || []).length > 1) {
      value = value.replace(/\./g, '');
    }
    const amount = Number(value);
    return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
  }

  function formatBRL(cents) {
    const value = (Number(cents) || 0) / 100;
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  }

  function normalizeTransaction(input) {
    if (!input || typeof input !== 'object') return null;
    const type = input.type === 'income' || input.kind === 'in' ? 'income' : 'expense';
    const amountCents = Math.round(Number(input.amountCents != null ? input.amountCents : Number(input.value) * 100));
    const description = String(input.description != null ? input.description : input.desc || '').trim().slice(0, 80);
    const date = String(input.date || '').slice(0, 10);
    if (!description || !(amountCents > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return {
      id: String(input.id || ''),
      type,
      amountCents,
      description,
      category: String(input.category || 'Outros').trim().slice(0, 48) || 'Outros',
      paymentMethod: String(input.paymentMethod || input.method || 'Não informado').trim().slice(0, 32),
      date,
      createdAt: String(input.createdAt || new Date().toISOString()),
      updatedAt: String(input.updatedAt || input.createdAt || new Date().toISOString())
    };
  }

  function compareNewest(a, b) {
    return String(b.date || '').localeCompare(String(a.date || '')) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')) ||
      String(b.id || '').localeCompare(String(a.id || ''));
  }

  function summarizeMonth(entries, month) {
    let incomeCents = 0;
    let expenseCents = 0;
    for (const entry of entries || []) {
      if (!entry || String(entry.date || '').slice(0, 7) !== month) continue;
      const amount = Math.max(0, Math.round(Number(entry.amountCents) || 0));
      if (entry.type === 'income') incomeCents += amount;
      else expenseCents += amount;
    }
    return { incomeCents, expenseCents, balanceCents: incomeCents - expenseCents };
  }

  function expensesByCategory(entries, month) {
    const totals = new Map();
    for (const entry of entries || []) {
      if (!entry || entry.type !== 'expense' || String(entry.date || '').slice(0, 7) !== month) continue;
      const category = String(entry.category || 'Outros');
      totals.set(category, (totals.get(category) || 0) + Math.max(0, Math.round(Number(entry.amountCents) || 0)));
    }
    return [...totals.entries()]
      .map(([category, amountCents]) => ({ category, amountCents }))
      .sort((a, b) => b.amountCents - a.amountCents || a.category.localeCompare(b.category, 'pt-BR'));
  }

  function filterTransactions(entries, filters) {
    const f = filters || {};
    const query = String(f.query || '').trim().toLocaleLowerCase('pt-BR');
    return (entries || []).filter(entry => {
      if (!entry) return false;
      if (f.month && f.month !== 'all' && String(entry.date || '').slice(0, 7) !== f.month) return false;
      if (f.type && f.type !== 'all' && entry.type !== f.type) return false;
      if (f.category && f.category !== 'all' && entry.category !== f.category) return false;
      if (query) {
        const haystack = [entry.description, entry.category, entry.paymentMethod]
          .join(' ').toLocaleLowerCase('pt-BR');
        if (!haystack.includes(query)) return false;
      }
      return true;
    }).slice().sort(compareNewest);
  }

  function validateDraft(draft) {
    const errors = {};
    if (draft.type !== 'income' && draft.type !== 'expense') errors.type = 'Escolha entrada ou saída.';
    if (!String(draft.description || '').trim()) errors.description = 'Informe uma descrição.';
    const cents = Math.round(Number(draft.amountCents) || 0);
    if (!(cents > 0)) errors.amountCents = 'O valor precisa ser maior que zero.';
    if (!String(draft.category || '').trim()) errors.category = 'Escolha uma categoria.';
    if (!PAYMENT_METHODS.includes(draft.paymentMethod)) errors.paymentMethod = 'Escolha uma forma de pagamento.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(draft.date || ''))) errors.date = 'Informe uma data válida.';
    return errors;
  }

  return {
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    PAYMENT_METHODS,
    localDateISO,
    currentMonth,
    formatMonth,
    parseAmountToCents,
    formatBRL,
    normalizeTransaction,
    compareNewest,
    summarizeMonth,
    expensesByCategory,
    filterTransactions,
    validateDraft
  };
});
