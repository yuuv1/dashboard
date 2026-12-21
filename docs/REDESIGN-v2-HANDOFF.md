> **Nota (2026-12-21):** a página Dinheiro descrita abaixo foi removida na v2.1.0 (ver `docs/VERSAO-2.1.0.md`). Este documento é apenas histórico.

# HANDOFF — Redesign do EdgeControl v2 (para a próxima IA)

> Última atualização: 2026-12-07 · branch `arena/993c285c-dashboard` → `main` (PR #34)
> Suíte: `npm run build:public && npm test` → **1256 ✅ / 0 ❌**

Este arquivo existe para que outra IA (com mais janela de contexto) continue o
trabalho sem precisar do histórico da conversa. Ele descreve **o que foi pedido,
o que foi decidido, o que mudou, o que falta e onde estão as armadilhas**.

**Resumo em 5 linhas:** o app virou **claro/escuro chapado** (2 temas, sem
metálico, sem imagem de fundo, 604 KB em vez de 1,26 MB), ganhou a página
**Dinheiro** (carteira pessoal) e ícones novos; nada do relatório/PDF mudou.
Os contratos frágeis são: `_public/index.html` é cópia exata do HTML,
`sw.js` = `SW_SRC` inline, e a v1 não se toca.
**Leia a §4 antes de editar qualquer coisa.**

### Índice
1. O pedido do usuário · 2. Arquitetura do arquivo · 3. O que mudou ·
4. **Regras que não podem quebrar** · 5. **Armadilhas** · 6. Testes ·
7. ECX (parado) · 8. O que falta · 9. Onde olhar · 10. Persistência ·
11. Verificação em 5 minutos

---

## 1. O pedido do usuário (em termos dele)

Redesenhar o app **EdgeControl** (gestão de capital para operações de mercado)
para um visual novo, e **acrescentar uma página "Dinheiro"** (carteira pessoal).

Decisões de escopo que vieram das escolhas do usuário:

| Decisão | O que foi escolhido |
|---|---|
| Tema | **Dois temas completos**: claro e escuro. Nada de paleta metálica, nada de imagem de fundo, nada de temas infinitos |
| Layout | **Chapado**: sem vidro/`backdrop-filter`, sem gradientes radiais, sombras discretas, cartões com borda de 1px |
| Tipografia | **Fontes do sistema** (sem Google Fonts, sem `Space Grotesk`) |
| Cores de resultado | **WIN sempre verde, LOSS sempre vermelho** nos dois temas (cor de marca, não se inverte) |
| Relatório (PDF) | **Não mexer** na lógica do relatório; só acompanha o tema |
| Rótulos | **Acessibilidade em pt-BR**: `aria-label` nos itens de menu e regiões |
| Sliders | Trilho na cor de acento (`--accent`) |
| Ícones | Regenerar os 13 PNGs do PWA no visual novo |
| Migração | Tema antigo do usuário **não pode quebrar** — precisa mapear para claro/escuro |

---

## 2. Arquitetura do app (mapa real do arquivo)

O app é **um único HTML** (`edgecontrol-glass-v2.html`, ~9.100 linhas, 604 KB)
com CSS + markup + JS inline. `_public/index.html` é uma **cópia literal**
gerada por `npm run build:public` — os testes comparam byte a byte.

### CSS (linhas ~20–730)

```
:root                     tokens do tema CLARO (--bg, --surf, --card, --accent, --green, --red…)
[data-theme="escuro"]     tokens do tema ESCURO (único seletor data-theme do arquivo)
#bg                       camada vazia chapada (só background:var(--bg))
#sidebar / #main / #hdr   casca
.page                     display:none  →  .page.active{display:flex;flex-direction:column}
@keyframes slotFade, tkScroll, slideUp, psIn
```

Blocos por tela (todos com comentário `/* ══ NOME ══ */`):
DASHBOARD, CARD, OVERVIEW, HERO NUMBERS, STATS MINI, DONUT, RECENT OPS,
OPERATIONS, ANALYTICS, **DINHEIRO**, SETTINGS, TOGGLE/SLIDER, TICKER,
SELETOR DE TEMA, PWA, TOAST, FAB, MODALS, ZONA DE PRINTS.

Depois vêm **duas** seções `@media` de celular (`max-width:820px` e
`max-width:540px`) e o CSS do **PRINT STUDIO** (~330 linhas).

### JS (linhas ~2.000–9.100)

Módulos, em ordem:

| Módulo | O que faz |
|---|---|
| `PALETA` / `syncPalette()` | lê as variáveis CSS do tema ativo e monta `PAL` (usado por todos os gráficos) |
| `TEMAS` / `applyTheme()` | **2 temas**, `paintThemeGrid()`, `pickTheme()`, `syncThemeUI()` |
| `STATE` | `makeInitialState()`, `migrateState()`, `S`, `save()`, `load()` |
| `ARMAZENAMENTO DE IMAGENS` | IndexedDB `edgecontrol_media` (prints como Blob/dataURL) |
| NAVIGATION | `nav(page, el)` — única função que troca de tela |
| PROFILE, SETTINGS, CATÁLOGOS | formulários e normalização de ativos/operacionais |
| TICKER, OPERATIONS, PRINTS DA OPERAÇÃO | CRUD de operações + upload de prints |
| PRINT STUDIO v2 | visor com zoom/anotação em camadas |
| GALERIA DE PRINTS | grades, categorias, busca |
| **DINHEIRO** | carteira pessoal (novo) |
| DASHBOARD / CHARTS / ANALYTICS | painéis e gráficos |
| BACKUP | import/export JSON (+ merge) |
| MODALS / UTILS / PWA | `showMod`, `fmtBRL`, instalação/offline |
| RELATÓRIO DE PERFORMANCE (PDF) | ~1.500 linhas: monta o documento, gráficos, exportação |
| GRÁFICOS AVANÇADOS / SLOTS | desenhos compartilhados painel↔relatório |
| INIT | `init()` (sequência de boot) |
| NUVEM GITHUB / BACKUP POR E-MAIL | sincronização Supabase + relay Brevo |
| DADOS PADRÃO DO SITE | `seedDefaultData()` (primeira visita) |

---

## 3. O que foi feito nesta rodada (e por quê)

### 3.1 Temas: de 15 + metálico para 2

**Antes:** `THEMES` com 15 temas (default, buttermilk, berry, denim, graphite,
gunmetal, basalt, obsidian, crimson, arctic, emerald, neon, lemon, peach,
space) + motor metálico (`metalGradient`, `applyMetal`, `mtApplyAll`, presets,
color pickers, velocidade) + imagem de fundo em base64 (~650 KB).

**Agora:**

```js
const THEMES=[{id:'claro',...},{id:'escuro',...}];   // com amostras (sw) para a grade
const LEGACY_THEMES=['default','buttermilk','berry','denim','graphite','gunmetal',
  'basalt','obsidian','crimson','arctic','emerald','neon','lemon','peach','space','light','dark'];
function normTheme(id){ /* dark|night→escuro · light|default|buttermilk|berry|denim→claro
                           · resto dos antigos→escuro · desconhecido→claro */ }
function isDarkTheme(id){ return normTheme(id)==='escuro'; }
function applyTheme(id,{silent}){ /* data-theme, meta theme-color, syncPalette(),
                                     rptApplyTheme(), paintThemeGrid(), save() */ }
```

**Regra de migração (importante):** o app **nunca** grava um nome de tema
antigo; `migrateState()` passa `S.theme` por `normTheme()`. Se algum backup
trouxer `"theme":"gunmetal"`, ele vira `"escuro"`.

**Apagado do arquivo:** `BG` (base64), `applyBg`, `bgToggle`, `bgOpacity`,
`buildThemeGrid`, todo o bloco do metal (`metalGradient`, `applyMetal`,
`mtApplyAll`, `rbStart/rbStop`, `buildPresets`, `selectPreset`,
`buildColorPickers`, `mtColorChange`, `mtToggleChange`, `mtSpeedChange`,
`syncMetalUI`), `S.metal`, `S.bg`, `S.rainbow`.

### 3.2 Página **Dinheiro** (nova)

- Tela `#page-money`, item de menu `#navMoney` (ícone 💵, rótulo curto "Caixa").
- **Modelo de dados** dentro de `S`:

```js
money: { startBalance: 0, entries: [
  { id, kind:'in'|'out', desc, category, value, date:'YYYY-MM-DD', createdAt }
]}
```

- Funções: `moneyAdd`, `moneyDel`, `moneyRender`, `moneyFilter`, `moneyTotals`,
  `moneyMonthTotals`, `moneyTypeChange`, `moneyPaintCats`, `moneyPickCat`,
  `moneyFmtDate`.
- Categorias por tipo (`MONEY_CATS`): receita = Salário, Freelance,
  Investimentos, Vendas, Reembolso, Outros; despesa = Mercado, Moradia,
  Transporte, Saúde, Educação, Lazer, Contas, Outros.
- **Onde é redesenhada:** em `nav('money')`, em `init()`, em `cloudApplyPack`,
  no `applyState`/`refresh` do Supabase e após importar backup.
- **Sync:** não precisa de tabela nova. O Supabase guarda o estado em
  `ec_user_state` e remove só `operations` (`stripOperations`) — `money` viaja
  junto. Se um dia moverem a carteira para tabela própria, ver
  `supabase/app-sync.js` (merge de operações + tombstones).

### 3.3 Menu

Desktop: 6 itens. Celular: grid de **6 colunas** na barra inferior com rótulos
curtos, pois a regra de legibilidade dos testes exige **≥11.5 px**.

| Item | Rótulo no PC | Rótulo no celular |
|---|---|---|
| Dashboard | Dashboard | Início |
| Operações | Operações | Ops |
| Dinheiro | Dinheiro | Caixa |
| Analytics | Analytics | Análise |
| Relatório | Relatório | Relatório |
| Configurações | Configurações | Ajustes |

O padrão é `<span class="nav-label nav-label-full">` + `nav-label-short`
(o curto só aparece em `max-width:820px`).

### 3.4 Ícones

`ferramentas/gerar-icones.js` desenha tudo com retângulos (sem fonte, sem SVG):

- fundo `#f4f5f9` (claro), tile `#161d2d` escuro arredondado, "E" branco;
- dois traços embaixo: verde `#0b8f6a` (WIN) e vermelho `#d81b4a` (LOSS);
- `maskable-*` usam quadrado cheio com margem de segurança de 18% (o Android recorta);
- favicon (64 px) não recebe os traços (viram sujeira).

Rodar: `node ferramentas/gerar-icones.js` (requer ImageMagick `convert`).

### 3.5 Outras limpezas

- Cabeçalho tinha um **bloco duplicado** (sobra de uma edição anterior): removido.
- `#bg` virou camada vazia; regras `.sph/.glow/.gl` e vars `--glass*` removidas.
- `:has()` do alternador receita/despesa virou classe `.on` via JS (compatibilidade).
- `data-chart-loading` → `data-chart-wait` (atributo e CSS).
- Manifest/`index.html`: `#dfe3f2` → `#f4f5f9`.
- SW `const CACHE='edgecontrol-v5'` (no `sw.js` **e** na cópia inline `SW_SRC` do HTML — os dois precisam casar, o teste compara).
- `EC_BUILD='2026-12-07.1-v2-claro-escuro'`.
- Seed (`dados/padrao-estado.json` / `dados/padrao.json`) regerado a partir do backup, sem `theme` extinto e sem `metal`/`bg`.

---

## 4. Regras que não podem ser quebradas (contratos dos testes)

1. **`_public/index.html` é cópia byte a byte** de `edgecontrol-glass-v2.html`.
   Sempre `npm run build:public` antes de `npm test`.
2. **`sw.js` e o bloco `SW_SRC` inline** precisam ser idênticos (o teste compara).
3. **v1 (`edgecontrol-glass.html`) intocado** — ela é o contrato dos testes de
   temas (15 temas) e de importação. Não editar.
4. **Celular legível:** nenhum texto < 11.5 px nas regras principais; o teste
   `test-mobile-performance.js` verifica `nav-item`, `op-mobile-title`, etc.
5. **Sem `backdrop-filter`** e **sem `radial-gradient`** — há `assert.doesNotMatch`.
6. **Sem Google Fonts** (`?family=`).
7. **Chart.js é local** (`vendor/chart.umd.min.js`) e carregado depois da
   primeira pintura (`ensureChartLibrary` + `requestIdleCallback`).
8. **Tema salvo** em `S.theme`; `applyTheme` com `{silent:true}` não salva.

---

## 5. Armadilhas já encontradas (não repetir)

| Armadilha | O que acontece / como evitar |
|---|---|
| **Números de linha não são estáveis** | Qualquer splice em Python desloca tudo. Sempre **re-grep** por âncora, nunca confie em números salvos |
| Base64 enorme | O avatar do perfil (~linha 5.900) é data URI grande; **não imprimir `sed` em volta dele** |
| `.arena/` não é snapshotado | Só use para rascunho; nada importante pode morar lá |
| `/tmp` não é gravável | Use caminhos dentro de `dashboard/` |
| `npm ls --depth=0` falha | Rode `npm install` antes de `npm test` |
| Substituir bloco de markup | Depois de trocar cartões/divs, **conte `<div>` × `</div>`** — um splice deixou `<div class="set-card">` duplicado |
| `Intl.NumberFormat` no BRL | Usa espaço inseparável (U+00A0) entre `R$` e o número — testes de texto precisam normalizar |
| `assert.deepEqual` em objeto criado no `vm` do jsdom | Protótipos diferentes → falha. Compare via `JSON.stringify` |
| ECX | **Nunca foi implementado.** `tests/test-extensions.js` é especificação (veja §7) |

---

## 6. Testes

`npm test` roda 19 arquivos em sequência; `tests/test-extensions.js` está **fora**
de propósito.

| Arquivo | Cobre |
|---|---|
| `test-core.js` | utilitários puros, normalização de operações |
| `test-dom.js` | app inteiro em jsdom: navegação, relatório, tabelas, temas, impressão |
| `test-dinheiro.js` | **novo**: carteira (21 verificações) |
| `test-mobile-performance.js` | layout de celular, legibilidade, boot, prints |
| `test-print-css.js` / `test-print-studio.js` | contrato de impressão e do estúdio |
| `test-import.js` / `test-merge.js` / `test-seed.js` | backup, merge, dados padrão |
| `test-email*.js` | relay Brevo + worker |
| `test-semanal.js` | relatório semanal |
| `test-sw.js` / `test-pwa-manifest.js` | service worker, manifest, ícones |
| `test-supabase-*.js` / `test-sync-two-devices.js` | schema, pareamento, dois aparelhos |
| `test-themes.js` | **v1** — 15 temas (não mexer) |

Comandos úteis:

```bash
npm install            # uma vez (jsdom + fake-indexeddb)
npm run build:public   # _public/index.html + ícones + sw
npm test               # suíte completa
npm run test:dinheiro  # só a carteira
node ferramentas/preview-serve.js   # preview em http://0.0.0.0:8080 (abre ?demo=1)
node ferramentas/gerar-icones.js    # refaz os 13 PNGs
npm run build:seed                  # regera dados/padrao*.json do backup de origem
```

---

## 7. ECX — o que é e por que está parado

Existe `tests/test-extensions.js` (≈90 verificações) descrevendo um **hospedeiro
de ferramentas externas**: abas `#ecxTabs`/`#ecxTabsAn`, slots `#ecxSlot`/`#ecxSlotAn`,
modal `#ecxMod`, `ECX_ROOT='ferramentas/'`, ponte `postMessage {ecx:1}` com
`pronto`/`serie`/`operacoes`/`ferramentas`/`erros`/`config`/`ativos`/`temas`,
kill switch, sandbox de iframe e `@media print` escondendo as abas.

**Estado real:** procura no repo inteiro (`grep`, `git log -S`, backups em
`_backup/`) **não encontra nenhuma dessas peças em v1 nem v2**. Ou seja: o teste
é uma **especificação combinada**, não uma regressão. Ele não está no `npm test`
e o cabeçalho do arquivo agora documenta isso.

**Se for implementar:** siga o teste como checklist; ele já define o contrato
inteiro (inclusive a matemática da série, conferida contra cálculo independente).
`ferramentas/ponte.js` e `ferramentas/visual-operacoes/` são as peças de
referência que já existem. Lembre de religar o arquivo no `npm test` depois.

---

## 8. O que falta / próximos passos sugeridos

Nada disso bloqueia o app — são melhorias.

1. **Relatório: presets de tema.** `RPT_THEMES` (~linha 6.462) ainda lista
   `Automático, Claro, Escuro, Papel`. Funciona (mapeia para claro/escuro via
   `rptApplyTheme`), mas o "Papel" é um visual antigo. Decidir se some.
2. **Carteira no Dashboard.** A página Dinheiro tem saldo/receitas/despesas,
   mas o Dashboard não mostra nada dela. Candidato natural: um cartão "Saldo
   da carteira" no `r3` ou no topo do painel.
3. **Carteira com import de CSV/OFX** e recorrência (mensal) — hoje é manual.
4. **Seed com carteira de exemplo.** Hoje `money` entra vazio (de propósito,
   para não inventar dado financeiro do usuário). Se quiser demo, use
   `ferramentas/build-seed.js` com lançamentos fictícios claramente marcados.
5. **ECX** (seção 7), se o usuário quiser as ferramentas externas de verdade.
6. **Fotos de perfil externas** (`ui-avatars.com`) degradam sem rede — trocar
   por iniciais em CSS resolveria de vez.
7. **Refatorar `migrateState`** em funções por domínio (`normalizeOperations`,
   `normalizeMoney`, …): já está grande e é o ponto que mais cresce.

---

## 9. Onde olhar primeiro (para economizar tokens)

```bash
grep -n "Tema"          edgecontrol-glass-v2.html    # cartão de tema nas Configurações
grep -n "themeGrid"     edgecontrol-glass-v2.html    # grade de temas + paintThemeGrid
grep -n "normTheme\|LEGACY_THEMES" edgecontrol-glass-v2.html
grep -n "page-money"    edgecontrol-glass-v2.html    # markup (~1140) + CSS (~262)
grep -n "DINHEIRO"      edgecontrol-glass-v2.html    # bloco JS da carteira (~5457)
grep -n "makeInitialState\|migrateState" edgecontrol-glass-v2.html
grep -n "EC_BUILD="     edgecontrol-glass-v2.html
grep -n "const CACHE="  sw.js
grep -n "RPT_THEMES=\|RPT_PAL=" edgecontrol-glass-v2.html
```

**Números de referência (2026-12-07):** 9.123 linhas · 614.534 bytes ·
`:root` na linha 27 · `[data-theme="escuro"]` na 63 · CSS de celular começa
em ~546 · `#page-money` CSS na 263 · JS da carteira na 5.457 · `EC_BUILD` na
8.200 · `init()` na 9.002. **Reconfira com grep antes de editar** — splices
deslocam tudo.

---

## 10. Persistência e chaves (para não inventar dado)

| Onde | Chave / detalhe |
|---|---|
| Estado do app | `localStorage['ec7']` (JSON de `S`) |
| Primeira visita já preenchida | `ecSeeded` + `dados/padrao-estado.json` |
| Backup completo (prints) | `dados/padrao.json` → IndexedDB |
| Prints | IndexedDB `edgecontrol_media` (Blob + dataURL) |
| Supabase (meta/estado) | tabelas `ec_user_state`, `ec_operations`; Storage privado |
| Nuvem GitHub (legado) | `ecCloud` |
| Demo | `?demo=1` |
| E-mail | `ferramentas/email-backup/` + relay Brevo |
| Service worker | `edgecontrol-v5` |

---

## 11. Como verificar que está tudo de pé (5 minutos)

```bash
npm install
npm run build:public
npm test                       # esperado: 1256 ✅ / 0 ❌
node ferramentas/preview-serve.js
# abra http://localhost:8080 → app em modo demo
#   • Configurações → 🎨 Tema: dois botões (Claro / Escuro) e o tema troca na hora
#   • Dinheiro: adicione uma receita e uma despesa; saldo = receitas − despesas
#   • recarregue: os lançamentos continuam lá
#   • devtools mobile (390×844): barra inferior com 6 itens e rótulos curtos
```

Se algo falhar: quase sempre é `_public/index.html` desatualizado (rode
`npm run build:public`) ou `sw.js` diferente do `SW_SRC` inline.
