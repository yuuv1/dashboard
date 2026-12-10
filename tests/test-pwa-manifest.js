/* Contrato de instalação dos dois PWAs independentes e do roteador principal. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = file => fs.existsSync(path.join(root, file));
const iconSize = file => {
  const bytes = fs.readFileSync(path.join(root, file));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} é PNG válido`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length };
};

/* EdgeControl permanece instalável no seu endereço antigo. */
const edgeManifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(edgeManifest.name, 'EdgeControl — Gestão de Capital');
assert.equal(edgeManifest.start_url, './edgecontrol-glass-v2.html');
assert.equal(edgeManifest.scope, './');
assert.equal(edgeManifest.display, 'standalone');
assert.ok(edgeManifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(edgeManifest.icons.some(icon => icon.sizes === '512x512'));
for (const icon of edgeManifest.icons) {
  assert.equal(icon.type, 'image/png');
  const file = icon.src.replace(/^\.\//, '');
  assert.ok(exists(file), `ícone EdgeControl existe: ${file}`);
  assert.ok(iconSize(file).bytes > 512, `${file} não está vazio`);
}
const edgeHtml = read('edgecontrol-glass-v2.html');
assert.match(edgeHtml, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
assert.match(edgeHtml, /<meta name="theme-color"/);
assert.ok(!/rel="manifest" href="blob:/.test(edgeHtml));

/* A raiz abre o app financeiro; ele declara manifest próprio em seu diretório. */
const rootIndex = read('index.html');
assert.match(rootIndex, /location\.(replace|assign)\('\.\/financeiro\//);
assert.match(rootIndex, /href="\.\/financeiro\/"/);
const financeHtml = read('financeiro/index.html');
assert.match(financeHtml, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
assert.match(financeHtml, /<meta name="theme-color" content="#09090b">/);
assert.match(financeHtml, /<link rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png">/);
const financeManifest = JSON.parse(read('financeiro/manifest.webmanifest'));
assert.equal(financeManifest.name, 'Controle Financeiro Pessoal');
assert.equal(financeManifest.short_name, 'Financeiro');
assert.equal(financeManifest.start_url, './');
assert.equal(financeManifest.scope, './');
assert.equal(financeManifest.display, 'standalone');
assert.equal(financeManifest.lang, 'pt-BR');
assert.ok(financeManifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(financeManifest.icons.some(icon => icon.sizes === '512x512'));
assert.ok(financeManifest.icons.some(icon => icon.purpose === 'maskable'));
for (const icon of financeManifest.icons) {
  assert.equal(icon.type, 'image/png');
  const file = path.join('financeiro', icon.src.replace(/^\.\//, ''));
  assert.ok(exists(file), `ícone financeiro existe: ${file}`);
  const size = iconSize(file);
  assert.ok(size.width >= 192 && size.height >= 192 && size.bytes > 512, `${file} tem resolução PWA suficiente`);
}
assert.equal(iconSize('financeiro/icons/icon-192.png').width, 192);
assert.equal(iconSize('financeiro/icons/icon-512.png').width, 512);
assert.equal(iconSize('financeiro/icons/maskable-512.png').width, 512);

/* Cada app possui cache e fallback próprios; o worker raiz ignora /financeiro/. */
const edgeSW = read('sw.js');
assert.match(edgeSW, /const CACHE='edgecontrol-v6'/);
assert.match(edgeSW, /const FINANCE_PATH=new URL\('\.\/financeiro\//);
assert.match(edgeSW, /url\.pathname\.startsWith\(FINANCE_PATH\)/);
const edgeCore = edgeSW.match(/const CORE=\[([\s\S]*?)\];/);
assert.ok(edgeCore);
const edgeAssets = [...edgeCore[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
for (const asset of ['./index.html', './edgecontrol-glass-v2.html', './edge-print/index.html', './manifest.webmanifest']) {
  assert.ok(edgeAssets.includes(asset), `pré-cache EdgeControl inclui ${asset}`);
}
assert.ok(!edgeAssets.some(asset => asset.startsWith('./financeiro/')), 'cache EdgeControl não pré-carrega assets financeiros');
for (const asset of edgeAssets) {
  if (asset === './') continue;
  assert.ok(exists(asset.replace(/^\.\//, '')), `asset do worker EdgeControl existe: ${asset}`);
}
const financeSW = read('financeiro/sw.js');
assert.match(financeSW, /controle-financeiro-shell-v1/);
assert.match(financeSW, /const CORE = \[/, 'worker financeiro tem shell próprio');
assert.match(financeSW, /cache\.match\('\.\/index\.html'\)/, 'offline do financeiro volta à própria tela');
assert.doesNotMatch(financeSW, /edgecontrol-glass-v2\.html|edgecontrol-v\d/);

/* GitHub Pages e o pacote Netlify publicam ambos os aplicativos em subpastas. */
const pages = read('.github/workflows/pages.yml');
for (const asset of ['cp -R financeiro edge-print _site/', '_site/financeiro/manifest.webmanifest', '_site/edge-print/index.html']) {
  assert.ok(pages.includes(asset), `workflow publica ${asset}`);
}
assert.ok(exists('_public/index.html'), 'pacote Netlify já foi construído');
assert.equal(read('_public/index.html'), rootIndex, '_public usa a entrada financeira do site');
assert.equal(read('_public/edgecontrol-glass-v2.html'), edgeHtml, '_public preserva EdgeControl no endereço secundário');
assert.equal(read('_public/sw.js'), edgeSW, '_public leva o worker EdgeControl em sincronia');
assert.equal(read('_public/financeiro/manifest.webmanifest'), read('financeiro/manifest.webmanifest'));
assert.equal(read('_public/financeiro/sw.js'), financeSW);
assert.ok(exists('_public/financeiro/icons/icon-512.png'));
assert.ok(exists('_public/edge-print/index.html'));
/* Edge Print como app secundário instalável: manifesto, service worker e ícones próprios. */
assert.ok(exists('edge-print/manifest.webmanifest'), 'edge-print declara manifesto próprio');
const printManifest = JSON.parse(read('edge-print/manifest.webmanifest'));
assert.equal(printManifest.name, 'Edge Print');
assert.equal(printManifest.short_name, 'Edge Print');
assert.equal(printManifest.start_url, './index.html');
assert.equal(printManifest.scope, './');
assert.equal(printManifest.display, 'standalone');
assert.equal(printManifest.lang, 'pt-BR');
assert.ok(printManifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(printManifest.icons.some(icon => icon.sizes === '512x512'));
for (const icon of printManifest.icons) {
  assert.equal(icon.type, 'image/png');
  const file = path.join('edge-print', icon.src.replace(/^\.\//, ''));
  assert.ok(exists(file), `ícone Edge Print existe: ${file}`);
  assert.ok(iconSize(file).bytes > 512, `${file} não está vazio`);
}
const printHtml = read('edge-print/index.html');
assert.match(printHtml, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
assert.match(printHtml, /<meta name="theme-color"/);
assert.ok(printHtml.includes('../financeiro/'), 'Edge Print tem link de volta ao Financeiro');
const printSW = read('edge-print/sw.js');
assert.match(printSW, /edge-print-shell-v1/);
assert.match(printSW, /const CORE = \[/);
assert.match(printSW, /cache\.match\('\.\/index\.html'\)/);
assert.doesNotMatch(printSW, /financeiro|controle-financeiro/);
assert.ok(exists('_public/edge-print/manifest.webmanifest'), '_public publica manifesto do Edge Print');
assert.ok(exists('_public/edge-print/sw.js'), '_public publica service worker do Edge Print');
assert.ok(exists('_public/edge-print/icons/icon-512.png'), '_public publica ícone do Edge Print');
assert.equal(read('_public/edge-print/manifest.webmanifest'), read('edge-print/manifest.webmanifest'));
assert.equal(read('_public/edge-print/sw.js'), printSW);
for (const file of ['vendor/supabase.min.js', 'supabase/runtime-config.js', 'supabase/app-sync.js', 'icones-app/icon-512.png']) {
  assert.ok(exists(path.join('_public', file)), `_public continua incluindo ${file}`);
}

const runtime = read('supabase/runtime-config.js');
assert.match(runtime, /https:\/\/[a-z0-9]+\.supabase\.co/);
assert.match(runtime, /sb_publishable_/);
assert.ok(!/service_role|sb_secret_/.test(runtime));

console.log('✅ PWA: financeiro e EdgeControl separados, instaláveis e publicados em escopos próprios');
