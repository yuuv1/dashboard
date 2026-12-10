# Dashboard — Controle Financeiro + Edge Print

O site agora tem dois aplicativos independentes:

- **Controle Financeiro** (`/financeiro/`) — aplicativo principal, PWA escuro e responsivo para registrar entradas e saídas. Os lançamentos ficam em um IndexedDB próprio, local ao aparelho, sem conexão bancária e sem sincronização com o EdgeControl.
- **Edge Print** (`/edge-print/`) — aplicativo secundário, aproveita o app existente em `edgecontrol-glass-v2.html` (historicamente chamado EdgeControl), com operações e ferramentas de impressão. O antigo recurso **Dinheiro** saiu dele; a migração dos lançamentos antigos para o Financeiro é local e feita na primeira abertura.

O endereço `/` abre o Controle Financeiro. Há atalhos para alternar entre os aplicativos na navegação de desktop e celular. Nenhum estado, regra de negócio ou banco ativo é compartilhado entre eles.

### 🔗 Online agora

**<https://yuuv1.github.io/dashboard/>** — a entrada principal encaminha para o PWA financeiro. No celular, instale o Financeiro pela opção *“Adicionar à tela inicial”* do navegador. O Edge Print continua acessível pelo menu *Aplicativos*.

| Peça | Estado |
|---|---|
| App principal | `financeiro/` — visão geral, extrato e lançamentos pessoais |
| App secundário | `edge-print/` encaminha para `edgecontrol-glass-v2.html` |
| PWA Financeiro | `financeiro/manifest.webmanifest` + `financeiro/sw.js`, escopo e cache próprios |
| PWA EdgeControl | `manifest.webmanifest` + `sw.js` na raiz, mantidos para compatibilidade |
| Dados financeiros | IndexedDB `controle-financeiro-v1`, local a cada aparelho; sem Supabase ou dados de operações |
| Edge Print | operações e prints preservam seus próprios dados locais, sincronização e backups |

---

## Mapa do repositório

| Onde | O que é |
|---|---|
| `financeiro/` | **aplicativo principal**: interface, regras, IndexedDB, manifest, service worker e ícones próprios |
| `edge-print/` | rota/nome do aplicativo secundário |
| `edgecontrol-glass-v2.html` | app atual do EdgeControl, usado pelo Edge Print |
| `edgecontrol-glass.html` | v1 intacta (não mexer) |
| `index.html` · `404.html` | entrada e retorno para o Controle Financeiro |
| `sw.js` · `manifest.webmanifest` | PWA do EdgeControl; o worker raiz não intercepta `/financeiro/` |
| `financeiro/sw.js` · `financeiro/manifest.webmanifest` | PWA independente do Controle Financeiro |
| `icones-app/` · `financeiro/icons/` | ícones separados para cada PWA |
| `vendor/` | Chart.js e Supabase JS locais, usados pelo EdgeControl |
| `supabase/` | configuração e sincronização do EdgeControl; não contém dados do Financeiro |
| `EdgeControl.bat` | servidor/atalho local no Windows para o app EdgeControl existente |
| `_public/` | pacote completo para arrastar no [Netlify Drop](https://app.netlify.com/drop) |
| `dados/backups/` | backups e fixtures do EdgeControl (veja `dados/LEIA-ME.md`) |
| `tests/` | suítes automatizadas (`npm test`) — não fazem parte dos apps publicados |
| `ferramentas/` | build, servidor de preview, geradores e utilitários de desenvolvimento |
| `docs/` | guias de instalação, nuvem, prints e backups do EdgeControl |
| `_arquivo/` · `_backup/` | versões antigas e snapshots, fora do runtime |

### Onde ficam os guias
- Instalar o EdgeControl no Windows: [`docs/COMO-INSTALAR.txt`](docs/COMO-INSTALAR.txt)
- Nuvem do EdgeControl (PC ↔ celular): [`docs/NUVEM-GITHUB.md`](docs/NUVEM-GITHUB.md)
- Estúdio de Prints: [`docs/PRINT-STUDIO-v2.md`](docs/PRINT-STUDIO-v2.md)
- Supabase do EdgeControl: [`supabase/README.md`](supabase/README.md)
- Backup por e-mail (EdgeControl): [`docs/EMAIL-BACKUP.md`](docs/EMAIL-BACKUP.md)
- Handoff histórico do redesign: [`docs/REDESIGN-v2-HANDOFF.md`](docs/REDESIGN-v2-HANDOFF.md)

---

## Usar

**Controle Financeiro:** abra a URL principal do site, ou diretamente `/financeiro/`. O mesmo app funciona em desktop e celular e pode ser instalado como PWA.

**Edge Print:** use o atalho *Aplicativos → Edge Print* no Financeiro. Dentro do Edge Print há um atalho *Financeiro* para voltar.

**Instalação local no Windows:** `EdgeControl.bat` continua abrindo o EdgeControl/Edge Print legado. Para desenvolver o Financeiro, suba o servidor de preview e abra `http://localhost:8080/financeiro/`.

### Dados entre PC e celular

O Financeiro é **local-first e offline**. Cada navegador/dispositivo guarda sua própria base; neste primeiro MVP, instalar no PC e no celular não sincroniza os lançamentos entre eles. A nuvem existente do EdgeControl sincroniza apenas dados do próprio EdgeControl/Edge Print.

Lançamentos salvos na antiga página Dinheiro do EdgeControl são copiados uma única vez para o Financeiro na primeira abertura. A forma de pagamento desses itens antigos aparece como *Não informado*. Depois da cópia, o EdgeControl deixa de manter/sincronizar o campo financeiro.

## Desenvolver e testar

```bash
npm install          # dependências de teste (jsdom + fake-indexeddb)
npm test             # EdgeControl, PWA, sincronização, interface móvel e Financeiro
npm run build:public # refaz _public/ com os dois aplicativos
npm run build:seed   # regera dados/padrao*.json do EdgeControl a partir de backup
npm run test:email   # suíte de e-mail (fetch dublado; nada é enviado)
node ferramentas/preview-serve.js   # servidor em http://0.0.0.0:8080
```

Os testes usam fixtures de `dados/backups/` e não alteram dados reais do navegador.

## Backup e recuperação do Edge Print

Os itens abaixo são exclusivos do app EdgeControl/Edge Print. O Financeiro não lê nem grava nesses backups.

| Recurso | O que faz |
|---|---|
| *Configurações → 🔒 Backup de Dados* | exporta/importa o estado do EdgeControl e seus prints |
| ☁️ Nuvem fácil / Supabase | sincroniza operações e prints do EdgeControl |
| 📧 Backup por e-mail | envia o backup do EdgeControl no período selecionado |
| ⏰ Semanal automático | GitHub Actions envia o backup semanal do EdgeControl |

## Publicar

- **GitHub Pages:** `.github/workflows/pages.yml` publica os dois apps, seus manifests, service workers e ícones, além dos assets do EdgeControl.
- **Netlify:** arraste `_public/` (gerado por `npm run build:public`). A raiz do pacote abre o Financeiro.
- Ao mudar os arquivos, rode `npm run build:public`; o teste de PWA verifica os dois manifests, os caches e o pacote.

## PWAs e separação offline

- O Financeiro tem manifest real em `financeiro/manifest.webmanifest`, escopo `./`, ícones próprios e cache `controle-financeiro-shell-v1`. Seus dados ficam no IndexedDB `controle-financeiro-v1`.
- O EdgeControl mantém o PWA legado na raiz. O worker `sw.js` ignora a rota `/financeiro/` e continua usando cache e fallback próprios. O conteúdo inline `SW_SRC` do HTML permanece em sincronia com `sw.js`.
- Use HTTPS (GitHub Pages/Netlify) para instalar os PWAs. No iPhone/iPad, use *Compartilhar → Adicionar à Tela de Início*; no desktop e Android, use o botão de instalação ou o menu do navegador.

## Arquivo morto

`_arquivo/` (versões antigas, ZIPs e uploads) e `_backup/` (snapshots) existem só para consulta — nada ali é usado em tempo de execução.
