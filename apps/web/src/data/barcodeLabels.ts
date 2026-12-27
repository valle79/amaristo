import { isValidEan13 } from '@amaristo/domain';
import { triggerDownload } from './catalogFiles';

export interface BarcodeLabelItem {
  barcode: string;
  skuCode: string;
  name: string;
  detail?: string;
}

const L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function encodeEan13(code: string): { bits: string; human: string } {
  const first = Number(code[0]);
  const parity = EAN_PARITY[first];
  let bits = '101';
  for (let i = 0; i < 6; i += 1) {
    const digit = Number(code[i + 1]);
    bits += parity[i] === 'L' ? L_CODES[digit] : G_CODES[digit];
  }
  bits += '01010';
  for (let i = 7; i < 13; i += 1) {
    bits += R_CODES[Number(code[i])];
  }
  bits += '101';
  return {
    bits,
    human: `${code[0]} ${code.slice(1, 7)} ${code.slice(7, 13)}`,
  };
}

function encodeCode128B(code: string): { bits: string; human: string } {
  const values: number[] = [104];
  let checksum = 104;
  for (let i = 0; i < code.length; i += 1) {
    const value = code.charCodeAt(i) - 32;
    if (value < 0 || value > 94) {
      throw new Error('El código de barras contiene caracteres no imprimibles');
    }
    values.push(value);
    checksum += value * (i + 1);
  }
  values.push(checksum % 103);
  values.push(106);
  return {
    bits: values.map((v) => CODE128_PATTERNS[v]).join(''),
    human: code,
  };
}

function barsFromBits(bits: string, moduleWidth: number, barHeight: number): string {
  const rects: string[] = [];
  let run = 0;
  for (let i = 0; i <= bits.length; i += 1) {
    if (i < bits.length && bits[i] === '1') {
      run += 1;
      continue;
    }
    if (run > 0) {
      const isGuard = i <= 3 || (i >= 45 && i <= 50) || i >= bits.length - 3;
      const height = isGuard && bits.length === 95 ? barHeight + 8 : barHeight;
      rects.push(`<rect x="${(i - run) * moduleWidth}" y="0" width="${run * moduleWidth}" height="${height}" fill="#0F172A" />`);
      run = 0;
    }
  }
  return rects.join('');
}

function buildBarcodeGraphic(code: string, moduleWidth: number, barHeight: number): {
  bars: string;
  modules: number;
  human: string;
} {
  const clean = code.trim();
  const encoded = isValidEan13(clean) ? encodeEan13(clean) : encodeCode128B(clean);
  return {
    bars: barsFromBits(encoded.bits, moduleWidth, barHeight),
    modules: encoded.bits.length,
    human: encoded.human,
  };
}

export function buildBarcodeSvg(code: string): string {
  const clean = code.trim();
  if (!clean) return '';
  const moduleWidth = 2;
  const quiet = 10 * moduleWidth;
  const { bars, modules, human } = buildBarcodeGraphic(clean, moduleWidth, 54);
  const width = modules * moduleWidth + quiet * 2;
  const height = 82;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Código de barras ${escapeXml(clean)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <g transform="translate(${quiet}, 6)">${bars}</g>
  <text x="${width / 2}" y="77" text-anchor="middle" font-family="monospace" font-size="13" fill="#0F172A">${escapeXml(human)}</text>
</svg>`;
}

export function buildBarcodeSheetSvg(items: BarcodeLabelItem[]): string {
  const cols = 2;
  const labelW = 320;
  const labelH = 150;
  const gap = 14;
  const margin = 20;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const width = margin * 2 + cols * labelW + (cols - 1) * gap;
  const height = margin * 2 + 30 + rows * labelH + (rows - 1) * gap;
  const cards = items.map((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (labelW + gap);
    const y = margin + 30 + row * (labelH + gap);
    const { bars, modules, human } = buildBarcodeGraphic(item.barcode, 1.4, 50);
    const quiet = 10 * 1.4;
    const graphicW = modules * 1.4 + quiet * 2;
    const scale = Math.min(1, (labelW - 24) / graphicW);
    const offsetX = (labelW - graphicW * scale) / 2 + quiet * scale;
    return `<g transform="translate(${x}, ${y})">
      <rect width="${labelW}" height="${labelH}" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
      <text x="12" y="20" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#0F172A">${escapeXml(truncate(item.name, 40))}</text>
      <text x="12" y="35" font-family="monospace" font-size="9" fill="#64748B">${escapeXml(item.skuCode)}${item.detail ? ` · ${escapeXml(truncate(item.detail, 24))}` : ''}</text>
      <g transform="translate(${offsetX}, 45) scale(${scale})">${bars}</g>
      <text x="${labelW / 2}" y="120" text-anchor="middle" font-family="monospace" font-size="11" fill="#0F172A">${escapeXml(human)}</text>
    </g>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#F8FAFC" />
  <text x="${margin}" y="22" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0F172A">Etiquetas de código de barras</text>
  ${cards}
</svg>`;
}

export function downloadBarcodeLabels(items: BarcodeLabelItem[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    new Blob([buildBarcodeSheetSvg(items)], { type: 'image/svg+xml;charset=utf-8' }),
    `codigos-de-barras-${stamp}.svg`,
  );
}

export function printBarcodeLabels(items: BarcodeLabelItem[]): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  const svg = buildBarcodeSheetSvg(items);
  win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas de código de barras</title>
  <style>@page { margin: 10mm; } body { margin: 0; background: #FFFFFF; } svg { display: block; }</style></head>
  <body>${svg}<script>window.onload = function () { window.print(); };</script></body></html>`);
  win.document.close();
  return true;
}
