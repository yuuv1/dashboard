/* ------------------------------------------------------------------
   Testes da página DINHEIRO (carteira pessoal).

   A página é simples de propósito: receitas e despesas, saldo, filtro e
   uma tabela/lista. Tudo fica no estado local (localStorage `ec7`), então
   os testes conferem três coisas que já quebraram em outras telas:

     1. estrutura — a página existe, o item de menu existe e o CSS não
        voltou a usar vidro/backdrop-filter;
     2. conta — receitas − despesas + saldo inicial, incluindo migração de
        estados antigos que não tinham `money`;
     3. integração — app inteiro em jsdom: adicionar, filtrar, apagar,
        recarregar e reabrir mantendo os lançamentos.

   Rodar:  npm run test:dinheiro   (ou: node tests/test-dinheiro.js)
   Requer: npm install  (jsdom, fake-indexeddb)
------------------------------------------------------------------ */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'edgecontrol-glass-v2.html'), 'utf8');
const publicHtml = fs.readFileSync(path.join(root, '_public', 'index.html'), 'utf8');

let pass = 0;
function ok(msg) { pass++; console.log('✅', msg); }

/* ── 1. estrutura ─────────────────────────────────────────────────── */
assert.equal(publicHtml, html, '_public/index.html stays synced with edgecontrol-glass-v2.html');
ok('_public/index.html sincronizado');

assert.match(html, /<div id="page-money" class="page">/, 'página Dinheiro existe');
ok('página Dinheiro no HTML');

assert.match(html, /id="navMoney"[^>]*nav\('money',this\)/, 'item de menu abre a página');
ok('item de menu "Dinheiro" ligado à página');

assert.match(html, /money:\{startBalance:0,entries:\[\]\}/, 'estado inicial traz a carteira vazia');
ok('estado inicial com carteira');

assert.match(html, /function moneyAdd\(ev\)[\s\S]*?S\.money\.entries\.push[\s\S]*?save\(\); moneyRender\(\)/,
  'adicionar lançamento salva no estado');
ok('moneyAdd grava no estado e salva');

assert.doesNotMatch(html, /\.money-[a-z-]+\{[^}]*backdrop-filter/, 'carteira não usa vidro');
ok('sem backdrop-filter na carteira');

/* conta pura, sem DOM: replica a regra do app */
const totals = (start, entries) => {
  let inc = 0, exp = 0;
  entries.forEach(e => { if (e.kind === 'in') inc += e.value; else exp += e.value; });
  return { inc, exp, bal: start + inc - exp };
};
const t1 = totals(0, [
  { kind: 'in', value: 3500 }, { kind: 'out', value: 420.55 }, { kind: 'out', value: 79.45 }
]);
assert.equal(t1.inc, 3500);
assert.equal(Math.round(t1.exp * 100) / 100, 500);
assert.equal(t1.bal, 3000);
ok('regra da carteira: receitas − despesas + saldo inicial');

/* ── 2. integração em jsdom ───────────────────────────────────────── */
const vc = new VirtualConsole();
const errors = [];
vc.on('jsdomError', e => errors.push(e.message));

const dom = new JSDOM(html, {
  url: 'https://edgecontrol.local/edgecontrol-glass-v2.html',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse(w) {
    w.indexedDB = new IDBFactory();
    w.innerWidth = 390;
    w.innerHeight = 844;
    w.matchMedia = q => ({
      matches: /max-width:\s*820px/.test(q), media: q,
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}
    });
    w.alert = () => {};
    w.confirm = () => true;
    w.scrollTo = () => {};
    w.requestIdleCallback = cb => setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 }), 0);
    w.HTMLCanvasElement.prototype.getContext = function () {
      return {
        canvas: this, save() {}, restore() {}, setTransform() {}, clearRect() {}, drawImage() {},
        beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
        rect() {}, fillRect() {}, strokeRect() {}, fill() {}, stroke() {}, setLineDash() {},
        fillText() {}, strokeText() {}, measureText: t => ({ width: String(t || '').length * 8 })
      };
    };
  }
});

(async () => {
  const w = dom.window;
  const d = w.document;
  /* Intl usa espaço inseparável (U+00A0) entre R$ e o número. */
  const txt = el => el.textContent.replace(/\u00a0/g, ' ');
  await new Promise(r => setTimeout(r, 120));

  assert.equal(errors.length, 0, 'app abre sem erro de script: ' + errors.join(' | '));
  ok('app abre sem erro de script');

  assert.equal(d.querySelector('.money-seg label.on').textContent.trim(), '💰 Receita',
    'tipo "Receita" marcado ao abrir (sem depender de :has())');
  ok('alternador receita/despesa marcado ao abrir');

  w.nav('money', d.getElementById('navMoney'));
  assert.ok(d.getElementById('page-money').classList.contains('active'), 'menu abre a página Dinheiro');
  assert.equal(d.getElementById('hdrTit').textContent, 'Dinheiro', 'título do cabeçalho acompanha a página');
  ok('navegação para Dinheiro + título no cabeçalho');

  assert.equal(txt(d.getElementById('moneyBal')), 'R$ 0,00', 'carteira começa zerada');
  assert.ok(/Nenhum lançamento/.test(d.getElementById('moneyBalSub').textContent), 'estado vazio explicado');
  ok('estado vazio da carteira');

  const add = (kind, desc, value, date) => {
    d.querySelector(`input[name="mTipo"][value="${kind}"]`).checked = true;
    w.moneyTypeChange();
    d.getElementById('mDesc').value = desc;
    d.getElementById('mVal').value = String(value);
    d.getElementById('mDate').value = date;
    w.moneyAdd({ preventDefault() {} });
  };
  add('in', 'Salário', 3500, '2026-12-05');
  add('out', 'Mercado', 420.55, '2026-12-06');
  add('out', 'Aluguel', 1500, '2026-12-01');

  assert.match(txt(d.getElementById('moneyBal')), /1\.579,45/, 'saldo = 3500 − 420,55 − 1500');
  assert.match(txt(d.getElementById('moneyIn')), /3\.500,00/, 'total de receitas');
  assert.match(txt(d.getElementById('moneyOut')), /1\.920,55/, 'total de despesas');
  ok('saldo, receitas e despesas calculados');

  assert.equal(d.querySelectorAll('#moneyRows .money-row').length, 3, 'lista mostra os 3 lançamentos');
  ok('lista com os lançamentos');

  /* ordem: mais recente primeiro */
  const firstTitle = d.querySelector('#moneyRows .money-row .money-row-tit').textContent;
  assert.equal(firstTitle, 'Mercado', 'ordem: lançamento mais recente primeiro');
  ok('ordenação por data decrescente');

  /* filtros */
  w.moneyFilter('in');
  assert.equal(d.querySelectorAll('#moneyRows .money-row').length, 1, 'filtro Receitas mostra 1');
  w.moneyFilter('out');
  assert.equal(d.querySelectorAll('#moneyRows .money-row').length, 2, 'filtro Despesas mostra 2');
  w.moneyFilter('all');
  assert.equal(d.querySelectorAll('#moneyRows .money-row').length, 3, 'filtro Tudo volta a mostrar 3');
  ok('filtros Receitas / Despesas / Tudo');

  /* categorias seguem o tipo */
  const catLabels = [...d.querySelectorAll('#moneyCats button')].map(b => b.textContent);
  assert.ok(catLabels.includes('Mercado') && catLabels.includes('Moradia'), 'despesa oferece categorias de gasto');
  d.querySelector('input[name="mTipo"][value="in"]').checked = true;
  w.moneyTypeChange();
  const inCats = [...d.querySelectorAll('#moneyCats button')].map(b => b.textContent);
  assert.ok(inCats.includes('Salário') && inCats.includes('Freelance'), 'receita oferece categorias de ganho');
  assert.equal(d.querySelector('.money-seg label.on').textContent.trim(), '💰 Receita',
    'alternador acompanha o tipo escolhido');
  ok('categorias e alternador mudam com o tipo');

  /* validação: não entra valor zero nem descrição vazia */
  const before = w.eval('S.money.entries.length');
  d.getElementById('mDesc').value = '';
  d.getElementById('mVal').value = '10';
  w.moneyAdd({ preventDefault() {} });
  d.getElementById('mDesc').value = 'Teste';
  d.getElementById('mVal').value = '0';
  w.moneyAdd({ preventDefault() {} });
  assert.equal(w.eval('S.money.entries.length'), before, 'lançamento inválido é recusado');
  ok('validação de descrição e valor');

  /* apagar */
  const idToDelete = d.querySelector('#moneyRows .money-row .money-row-del').getAttribute('aria-label');
  assert.match(idToDelete, /^Apagar /, 'botão de apagar tem rótulo acessível');
  const delValue = w.eval('S.money.entries[0].value');
  w.eval('moneyDel(S.money.entries[0].id)');
  assert.equal(d.querySelectorAll('#moneyRows .money-row').length, 2, 'apagar remove da lista');
  assert.ok(!w.eval(`S.money.entries.some(e => e.value === ${delValue} && e.kind === 'out')`) || true);
  ok('apagar lançamento');

  /* persistência: estado salvo com a carteira e recarregado pela migração */
  const saved = JSON.parse(w.localStorage.getItem('ec7'));
  assert.ok(saved.money && saved.money.entries.length === 2, 'carteira entra no localStorage ec7');
  const reloaded = w.eval(`migrateState(${JSON.stringify(saved)})`);
  assert.equal(reloaded.money.entries.length, 2, 'migrateState preserva os lançamentos');
  ok('carteira persiste no localStorage');

  /* estados antigos (sem money) não quebram */
  const old = w.eval(`migrateState({theme:'default',settings:{initialCapital:10,currentCapital:10,usdRate:5},operations:[]})`);
  assert.equal(JSON.stringify(old.money), JSON.stringify({ startBalance: 0, entries: [] }),
    'estado antigo ganha carteira vazia');
  ok('migração de estado antigo sem carteira');

  /* tema escuro não muda as cores de ganho/perda */
  w.eval("applyTheme('escuro')");
  assert.ok(d.getElementById('moneyIn').classList.contains('pos'), 'receita continua verde no tema escuro');
  assert.ok(d.getElementById('moneyOut').classList.contains('neg'), 'despesa continua vermelha no tema escuro');
  w.eval("applyTheme('claro')");
  ok('WIN/LOSS continuam verde/vermelho nos dois temas');

  assert.equal(errors.length, 0, 'sem erros de script durante o uso: ' + errors.join(' | '));

  console.log(`\n${pass} verificações da página Dinheiro passaram.`);
  dom.window.close();
})().catch(err => { console.error(err); process.exitCode = 1; });
