#!/usr/bin/env node
/* Monta o site estático completo: Controle Financeiro como entrada principal
   e EdgeControl/Edge Print como aplicativo secundário independente. */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, '_public');

const files = [
  ['index.html', 'index.html'],
  ['404.html', '404.html'],
  ['edgecontrol-glass-v2.html', 'edgecontrol-glass-v2.html'],
  ['edgecontrol-glass.html', 'edgecontrol-glass.html'],
  ['sw.js', 'sw.js'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['vendor/chart.umd.min.js', 'vendor/chart.umd.min.js'],
  ['vendor/chartjs-LICENSE.txt', 'vendor/chartjs-LICENSE.txt'],
  ['vendor/supabase.min.js', 'vendor/supabase.min.js'],
  ['vendor/supabase-LICENSE.txt', 'vendor/supabase-LICENSE.txt'],
  ['supabase/runtime-config.js', 'supabase/runtime-config.js'],
  ['supabase/app-sync.js', 'supabase/app-sync.js'],
  ['dados/padrao.json', 'dados/padrao.json'],
  ['dados/padrao-estado.json', 'dados/padrao-estado.json']
];
for (const name of ['favicon.png', 'icon-128.png', 'icon-144.png', 'icon-152.png', 'icon-180.png', 'icon-192.png', 'icon-256.png', 'icon-384.png', 'icon-512.png', 'maskable-192.png', 'maskable-512.png']) {
  const src = `icones-app/${name}`;
  if (fs.existsSync(path.join(root, src))) files.push([src, src]);
}

for (const [from, to] of files) {
  const src = path.join(root, from);
  const dst = path.join(out, to);
  if (!fs.existsSync(src)) {
    console.error(`faltando no repositório: ${from}`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

for (const directory of ['financeiro', 'edge-print']) {
  const src = path.join(root, directory);
  const dst = path.join(out, directory);
  if (!fs.existsSync(src)) {
    console.error(`faltando no repositório: ${directory}/`);
    process.exit(1);
  }
  fs.cpSync(src, dst, { recursive: true });
}

console.log(`_public pronto: ${files.length + 2} arquivos/árvores (financeiro + Edge Print).`);
