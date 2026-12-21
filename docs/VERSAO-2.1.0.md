# EdgeControl v2.1.0 — versão restaurada (sem Controle Financeiro)

> Data: 2026-12-21 · Build `2026-12-21.1-v2.1.0` · Cache do service worker `edgecontrol-v6`

## 1. O que é esta versão

Volta o repositório ao último estado que funcionava **antes** da criação do
sistema de **Controle Financeiro** (`financeiro/`) e do app **Edge Print** separado.

- Base restaurada: commit `0e72478` (merge da PR #34, 2026-12-08), que já continha
  o redesign claro/escuro do EdgeControl v2.
- A página **Dinheiro** (carteira pessoal que existia dentro do EdgeControl desde a PR #34) também foi **removida** nesta versão, a pedido do usuário: markup, estilos, lógica, item de menu, campo `money` do estado (descartado na migração), testes e dados padrão.
- Testes: `npm test` passa completo (exit 0) neste estado.
- Ficou de fora desta versão: tudo que foi criado a partir da PR #35 (2026-12-09).

## 2. Recapitulação das alterações removidas (PRs #35 a #42)

| PR | Data | Alteração |
|---|---|---|
| #35 | 09/12 | Criação do **Controle Financeiro** (`financeiro/`) e do Edge Print como app secundário |
| #36 | 09/12 | Melhora da interface mobile do Controle Financeiro |
| #37 | 09/12 | Visual mobile moderno do Controle Financeiro |
| #38 | 09/12 | Redesign mobile estilo app de banco no Controle Financeiro |
| #39 | 09/12 | Controle Financeiro como app principal; Edge Print secundário |
| #40 | 09/12 | Correção do redirecionamento da raiz para o Controle Financeiro |
| #41 | 09/12 | Redirecionamento da raiz forçado, com limpeza do cache do service worker |
| #42 | 10/12 | Redesign completo mobile (app de banco) |

Resumo do que existia nesses PRs:

- **Controle Financeiro** (`/financeiro/`): PWA próprio, lançamentos pessoais em
  IndexedDB local (`controle-financeiro-v1`), sem sincronização entre aparelhos.
- **Edge Print** (`/edge-print/`): o app de operações/prints passou a ser secundário.
- A raiz do site (`/`) passou a abrir o Controle Financeiro.
- Redesign mobile em estilo de app bancário.

## 3. Onde está o código removido

O código do Controle Financeiro e do Edge Print (versão de 03949d2) foi preservado,
fora do runtime, em:

- `_arquivo/controle-financeiro-2026-12-10/financeiro/`
- `_arquivo/controle-financeiro-2026-12-10/edge-print/`

Nada ali é publicado nem usado pelo app restaurado. Para voltar a usar o
Controle Financeiro, basta reverter este commit ou consultar o commit `03949d2`
(branch `main` no GitHub).

## 4. Pastas e organização

- Raiz: apps e entradas (`index.html`, `404.html`, `edgecontrol-glass*.html`, `sw.js`,
  `manifest.webmanifest`, `EdgeControl.bat`) continuam na raiz porque os testes e o
  workflow do GitHub Pages dependem desses caminhos.
- `_arquivo/`: versões antigas, ZIPs, uploads e agora o Controle Financeiro arquivado.
- `_backup/`: snapshots das versões estáveis.
- `_public/`: pacote gerado por `npm run build:public` (Netlify Drop / Pages).
- `dados/`, `docs/`, `ferramentas/`, `supabase/`, `vendor/`, `icones-app/`, `cloud/`: como antes.

## 5. Como gerar e testar

```bash
npm install
npm run build:public   # regenera _public/
npm test               # suíte completa
```
