/* Contratos do novo Controle Financeiro e da separação com EdgeControl. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Core = require('../financeiro/core.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const financeHtml = read('financeiro/index.html');
const financeApp = read('financeiro/app.js');
const financeCSS = read('financeiro/styles.css');
const edgePrint = read('edgecontrol-glass-v2.html');

let passed = 0;
function check(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log('✅', message);
}

/* Domain rules: integer centavos, month totals, category chart and statement filters. */
assert.equal(Core.parseAmountToCents('1.234,56'), 123456);
assert.equal(Core.parseAmountToCents('45,7'), 4570);
assert.equal(Core.parseAmountToCents('45.70'), 4570);
assert.equal(Core.parseAmountToCents('1.234.567'), 123456700);
check(true, 'valores em reais são convertidos para centavos sem arredondamento binário');

const records = [
  { id: 'a', type: 'income', amountCents: 350000, description: 'Salário', category: 'Salário', paymentMethod: 'Pix', date: '2026-12-05', createdAt: '2026-12-05T10:00:00Z' },
  { id: 'b', type: 'expense', amountCents: 42550, description: 'Mercado', category: 'Alimentação', paymentMethod: 'Crédito', date: '2026-12-06', createdAt: '2026-12-06T10:00:00Z' },
  { id: 'c', type: 'expense', amountCents: 150000, description: 'Aluguel', category: 'Moradia', paymentMethod: 'Pix', date: '2026-12-01', createdAt: '2026-12-01T10:00:00Z' },
  { id: 'd', type: 'income', amountCents: 20000, description: 'Reembolso', category: 'Outros', paymentMethod: 'Dinheiro', date: '2026-11-29', createdAt: '2026-11-29T10:00:00Z' }
];
const totals = Core.summarizeMonth(records, '2026-12');
assert.deepEqual(totals, { incomeCents: 350000, expenseCents: 192550, balanceCents: 157450 });
check(true, 'saldo mensal é entradas menos saídas e ignora outros meses');
assert.deepEqual(Core.expensesByCategory(records, '2026-12'), [
  { category: 'Moradia', amountCents: 150000 },
  { category: 'Alimentação', amountCents: 42550 }
]);
check(true, 'gráfico agrega somente saídas do mês por categoria');
assert.equal(Core.filterTransactions(records, { type: 'expense', query: 'ALIMENTAÇÃO' }).length, 1);
assert.equal(Core.filterTransactions(records, { month: '2026-12', category: 'Moradia' }).length, 1);
assert.equal(Core.filterTransactions(records, { month: 'all' }).length, 4);
check(true, 'extrato filtra texto, tipo, categoria e mês sem alterar os dados');
assert.equal(Core.validateDraft({ type: 'expense', amountCents: 0, description: '', category: '', paymentMethod: 'Cartão', date: '' }).amountCents,
  'O valor precisa ser maior que zero.');
check(true, 'validação recusa valores zerados e campos inválidos');

/* UI and app boundary: EdgeControl no longer offers Dinheiro; only the
   one-time legacy adapter can see the old ec7.money payload. */
assert.doesNotMatch(edgePrint, /id="page-money"|id="navMoney"|function moneyAdd\(|function moneyRender\(/);
assert.doesNotMatch(edgePrint, /money:\{startBalance/);
assert.match(edgePrint, /delete out\.money;/);
assert.match(edgePrint, /edgeprint-money-migration-v1/);
check(true, 'Dinheiro saiu do EdgeControl e os lançamentos antigos têm ponte de migração local');
assert.match(edgePrint, /href="\.\/financeiro\/"[^>]*aria-label="Voltar ao Controle Financeiro"/);
assert.match(financeHtml, /href="\.\.\/edge-print\/"[^>]*aria-label="Abrir Edge Print"/);
assert.match(financeHtml, /class="mobile-nav"[\s\S]*?Edge Print/);
check(true, 'há navegação de ida e volta entre Financeiro e Edge Print');
assert.match(financeHtml, /id="month-picker" type="month"/);
for (const field of ['amount-input', 'description-input', 'category-input', 'payment-input', 'date-input']) {
  assert.match(financeHtml, new RegExp(`id="${field}"`));
}
assert.match(financeHtml, /id="view-statement"/);
assert.match(financeHtml, /id="category-chart"/);
assert.match(financeHtml, /id="recent-list"/);
check(true, 'telas, seletor mensal, gráfico e formulário incluem os requisitos do MVP');
assert.match(financeApp, /controle-financeiro:month/);
assert.match(financeApp, /controle-financeiro-v1/);
assert.match(financeApp, /edgeprint-money-migration-v1/);
assert.doesNotMatch(financeHtml, /supabase|app-sync\.js|edgecontrol_media/);
check(true, 'o app usa armazenamento próprio; a única leitura do EdgeControl é a migração inicial');
assert.match(financeCSS, /color-scheme: dark/);
assert.match(financeCSS, /@media \(max-width: 820px\)/);
assert.match(financeCSS, /mobile-nav/);
check(true, 'tema escuro e navegação responsiva para celular estão definidos');

console.log(`\n${passed} verificações do Controle Financeiro passaram.`);
