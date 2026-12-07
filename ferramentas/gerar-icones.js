#!/usr/bin/env node
/* ------------------------------------------------------------------
   Gera os ícones do app (PWA) no visual novo: fundo claro chapado,
   tile arredondado escuro (quase preto-azulado) e o "E" em branco.

   Por que assim:
   - o ícone antigo era navy + mármore + ouro do tema metálico do v1,
     que saiu do app;
   - o v2 é claro, chapado e sem brilho — o ícone segue a mesma língua;
   - o "E" é desenhado com retângulos (sem fonte), então sai igual em
     qualquer máquina, sem depender de DejaVu/Segoe.

   Rodar:  node ferramentas/gerar-icones.js
   Requer: ImageMagick (`convert`) no PATH.
   Saída:  icones-app/*.png  (13 arquivos do manifest + iOS + favicon)
------------------------------------------------------------------ */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'icones-app');

/* Paleta = tokens do v2 (:root) */
const BG = '#f4f5f9';       /* --bg claro */
const TILE = '#161d2d';     /* tile escuro chapado */
const INK = '#ffffff';
const ACCENT = '#4f46e5';   /* --accent */
const GREEN = '#0b8f6a';    /* --green (WIN) */
const RED = '#d81b4a';      /* --red (LOSS) */

const SIZES = [
  ['favicon.png', 64],
  ['icon-72.png', 72],
  ['icon-96.png', 96],
  ['icon-128.png', 128],
  ['icon-144.png', 144],
  ['icon-152.png', 152],
  ['icon-180.png', 180],
  ['icon-192.png', 192],
  ['icon-256.png', 256],
  ['icon-384.png', 384],
  ['icon-512.png', 512],
  ['maskable-192.png', 192],
  ['maskable-512.png', 512]
];

/* Geometria do "E", em fração do tile (0..1). Desenhado como barras. */
function eBars(tile, ox, oy) {
  const u = tile / 100;                     /* unidade de grade */
  const x = ox + 24 * u, w = 52 * u;        /* largura do E */
  const h = 12 * u;                         /* espessura da barra */
  const top = oy + 26 * u, bottom = oy + 74 * u;
  const mid = oy + 50 * u - h / 2;
  return [
    `rectangle ${x},${top} ${x + w},${top + h}`,                 /* topo */
    `rectangle ${x},${mid} ${x + w * 0.78},${mid + h}`,          /* meio */
    `rectangle ${x},${bottom - h} ${x + w},${bottom}`,           /* base */
    `rectangle ${x},${top} ${x + 16 * u},${bottom}`              /* haste */
  ];
}

function drawArgs(size, maskable) {
  /* maskable: o Android recorta as bordas — a arte fica no miolo seguro. */
  const pad = maskable ? size * 0.18 : 0;
  const tile = size - pad * 2;
  const r = size * (maskable ? 0.17 : 0.115);
  const ox = (size - tile) / 2, oy = (size - tile) / 2;

  const args = [
    '-size', `${size}x${size}`, `xc:${BG}`,
    '-fill', TILE,
    /* tile arredondado cheio (o maskable é um quadrado: o SO recorta) */
    ...(maskable
      ? ['-draw', `rectangle ${ox},${oy} ${ox + tile},${oy + tile}`]
      : ['-draw', `roundrectangle ${ox},${oy} ${ox + tile},${oy + tile} ${r},${r}`]),
    '-fill', INK,
    ...eBars(tile, ox, oy).flatMap(cmd => ['-stroke', 'none', '-draw', cmd])
  ];

  /* detalhe de assinatura: dois traços finos WIN/LOSS sob o E */
  const u = tile / 100;
  const lineY = oy + 84 * u;
  const lineH = Math.max(1, Math.round(tile * 0.022));
  args.push(
    '-fill', GREEN,
    '-draw', `rectangle ${ox + 26 * u},${lineY} ${ox + 48 * u},${lineY + lineH}`,
    '-fill', RED,
    '-draw', `rectangle ${ox + 52 * u},${lineY} ${ox + 74 * u},${lineY + lineH}`
  );

  /* favicon pequeno: o detalhe vira sujeira — remove em <80 px */
  if (size < 80) {
    const cut = args.lastIndexOf('-fill');
    args.splice(args.length - 4, 4);
  }
  return args;
}

function raio() {
  try { execFileSync('convert', ['-version'], { stdio: 'ignore' }); return true; }
  catch (_) { return false; }
}

if (!raio()) {
  console.error('ImageMagick (convert) não encontrado no PATH.');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

for (const [name, size] of SIZES) {
  const maskable = name.startsWith('maskable-');
  const file = path.join(OUT, name);
  execFileSync('convert', [...drawArgs(size, maskable), file], { stdio: 'ignore' });
  process.stdout.write(`  ${name.padEnd(18)} ${size}×${size}  ${(fs.statSync(file).size / 1024).toFixed(1)} KB\n`);
}
console.log(`\n${SIZES.length} ícones gerados em icones-app/ (fundo ${BG}, tile ${TILE}, acento ${ACCENT}).`);
