import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { PDF_LOGO } from './pdf-brand';

/** Relatório em PDF gerado no próprio aparelho: sem janela do navegador e sem rede. */
export type ReportLine = {
  text: string; strong?: boolean; right?: string; heading?: boolean;
  /** Participação de 0 a 1, desenhada como barra fina. */ bar?: number;
  /** Quadros de destaque lado a lado (até três). */ metrics?: ReadonlyArray<{ label: string; value: string; note?: string }>;
  bullet?: boolean; muted?: boolean; detail?: string;
};

// Helvetica em WinAnsi: acentos do português saem como escritos.
const WIDTHS = {
  F1: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  FB: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584],
};
type Font = keyof typeof WIDTHS;
const clean = (value: string) => String(value).normalize('NFC').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\u2013\u2014]/g, '-')
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...').replace(/[^\x20-\x7e\xa1-\xff]/g, '');
const measure = (value: string, font: Font, size: number) => [...clean(value)].reduce((sum, char) => {
  const code = char === '·' ? 46 : (char.normalize('NFD').charCodeAt(0));
  return sum + (WIDTHS[font][code - 32] ?? 556);
}, 0) * size / 1000;
const escape = (value: string) => clean(value).replace(/([\\()])/g, '\\$1');
const wrap = (value: string, font: Font, size: number, max: number) => {
  const lines: string[] = [];
  for (let word of clean(value).split(/\s+/).filter(Boolean)) {
    while (measure(word, font, size) > max) {
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut), font, size) > max) cut--;
      lines.push(word.slice(0, cut)); word = word.slice(cut);
    }
    const last = lines[lines.length - 1];
    if (last !== undefined && measure(`${last} ${word}`, font, size) <= max) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
  }
  return lines;
};

// Mesmas cores das imagens de checklist e de rota (lib/route-share-card.ts).
const BG = '0.031 0.106 0.11', WHITE = '1 1 1', TEXT = '0.886 0.91 0.941', BRIGHT = '0.973 0.98 0.988', GRAY = '0.58 0.64 0.72', PANEL = '0.075 0.141 0.165', 
  EMERALD = '0.204 0.827 0.6', TOP = '0.063 0.725 0.506', MINT = '0.431 0.906 0.718', BADGE = '0.071 0.216 0.173', TRACK = '0.11 0.192 0.251', AMBER = '0.984 0.749 0.141', RULE = '0.122 0.2 0.231';
const LEFT = 42, WIDTH = 511, BOTTOM = 56;

export function buildTextReportPdf(title: string, lines: readonly ReportLine[]): string {
  const sheet = () => [`${BG} rg 0 0 595 842 re f`, `${TOP} rg 0 836 595 6 re f`];
  const pages: string[][] = [sheet()];
  let y = 0;
  const out = (command: string) => pages[pages.length - 1].push(command);
  const write = (font: Font, size: number, x: number, top: number, text: string, color = TEXT) => out(`${color} rg BT /${font} ${size} Tf ${x.toFixed(1)} ${top} Td (${escape(text)}) Tj ET`);
  const rect = (color: string, x: number, bottom: number, width: number, height: number) => out(`${color} rg ${x.toFixed(1)} ${bottom} ${width.toFixed(1)} ${height} re f`);
  const round = (color: string, x: number, bottom: number, w: number, h: number, radius: number) => {
    const r = Math.min(radius, w / 2, h / 2), k = r * 0.45, f = (n: number) => n.toFixed(1);
    out(`${color} rg ${f(x + r)} ${f(bottom)} m ${f(x + w - r)} ${f(bottom)} l ${f(x + w - k)} ${f(bottom)} ${f(x + w)} ${f(bottom + k)} ${f(x + w)} ${f(bottom + r)} c ${f(x + w)} ${f(bottom + h - r)} l ${f(x + w)} ${f(bottom + h - k)} ${f(x + w - k)} ${f(bottom + h)} ${f(x + w - r)} ${f(bottom + h)} c ${f(x + r)} ${f(bottom + h)} l ${f(x + k)} ${f(bottom + h)} ${f(x)} ${f(bottom + h - k)} ${f(x)} ${f(bottom + h - r)} c ${f(x)} ${f(bottom + r)} l ${f(x)} ${f(bottom + k)} ${f(x + k)} ${f(bottom)} ${f(x + r)} ${f(bottom)} c f`);
  };
  const newPage = () => { pages.push(sheet()); write('FB', 9.5, LEFT, 808, title, GRAY); y = 778; };
  const room = (needed: number) => { if (y - needed < BOTTOM) newPage(); };

  // Cabeçalho igual ao das imagens: selo, nome do app e contexto.
  out(`q 46 0 0 46 ${LEFT} 772 cm /Logo Do Q`);
  write('FB', 13, 100, 800, 'DFL ENTREGAS', EMERALD);
  const [head, ...rest] = title.split(' - ');
  write('F1', 11, 100, 782, rest.join(' - ') || head, GRAY);
  const name = rest.length ? head : '';
  if (name) {
    let size = 27;
    while (size > 15 && measure(name, 'FB', size) > WIDTH) size -= 1;
    write('FB', size, LEFT, 732, name, WHITE);
  }
  y = name ? 704 : 736;

  // Altura de uma linha, para não separar o título da primeira linha da seção.
  const height = (line: ReportLine) => line.metrics ? 82 : line.heading ? 34
    : wrap(line.text, line.strong ? 'FB' : 'F1', 10.5, line.right ? WIDTH - measure(line.right, 'FB', 10.5) - 16 : line.bullet ? WIDTH - 16 : WIDTH).length * 15
      + (typeof line.bar === 'number' ? 12 : 4) + (line.detail ? wrap(line.detail, 'F1', 9.5, WIDTH - 16).length * 13 : 0);

  for (const [at, line] of lines.entries()) {
    if (line.metrics) {
      const cards = line.metrics.slice(0, 3), gap = 10, w = (WIDTH - gap * (cards.length - 1)) / cards.length;
      y -= 8; room(82);
      cards.forEach((card, index) => {
        const x = LEFT + index * (w + gap);
        round(PANEL, x, y - 62, w, 74, 10);
        write('F1', 9, x + 12, y - 4, card.label, GRAY);
        let big = 19;
        while (big > 11 && measure(card.value, 'FB', big) > w - 24) big -= 1;
        write('FB', big, x + 12, y - 30, card.value, index === 0 ? AMBER : BRIGHT);
        if (card.note) write('F1', 8.5, x + 12, y - 50, card.note, GRAY);
      });
      y -= 82; continue;
    }
    if (line.heading) {
      // O título vai junto com a seção inteira quando ela cabe numa página.
      let block = 34;
      for (let next = at + 1; next < lines.length && !lines[next].heading; next++) block += height(lines[next]);
      room(block < 420 ? block : 70);
      y -= 10;
      if (/Ligeiro/.test(line.text)) {
        // Selo do Ligeiro (raio), como na imagem do checklist.
        round(BADGE, LEFT, y - 7, 24, 24, 7);
        out(`${MINT} RG 1.5 w 1 j ${LEFT + 14} ${y + 13} m ${LEFT + 7} ${y + 4} l ${LEFT + 12} ${y + 4} l ${LEFT + 11} ${y - 3} l ${LEFT + 18} ${y + 7} l ${LEFT + 13} ${y + 7} l h S`);
        write('FB', 13, LEFT + 32, y + 1, line.text, MINT); y -= 28; continue;
      }
      write('FB', 13, LEFT, y + 1, line.text, BRIGHT); y -= 24; continue;
    }
    const font: Font = line.strong ? 'FB' : 'F1', color = line.muted ? GRAY : TEXT, indent = line.bullet ? 14 : 0;
    const textSize = line.muted ? 9 : 10.5, leading = line.muted ? 13 : 15;
    const rightWidth = line.right ? measure(line.right, 'FB', 10.5) : 0;
    const parts = wrap(line.text, font, textSize, WIDTH - indent - (line.right ? rightWidth + 16 : 0));
    const detail = line.detail ? wrap(line.detail, 'F1', 9.5, WIDTH - indent) : [];
    room(parts.length * leading + detail.length * 13 + (typeof line.bar === 'number' ? 12 : 4));
    if (line.bullet) round(MINT, LEFT + 2, y + 1, 5, 5, 2.5);
    parts.forEach((part, index) => {
      write(font, textSize, LEFT + indent, y, part, color);
      if (index === 0 && line.right) write('FB', 10.5, LEFT + WIDTH - rightWidth, y, line.right, BRIGHT);
      y -= leading;
    });
    for (const part of detail) { write('F1', 9.5, LEFT + indent, y + 1, part, GRAY); y -= 13; }
    if (typeof line.bar === 'number') {
      round(TRACK, LEFT, y + 5, WIDTH, 5, 2.5);
      if (line.bar > 0) round(EMERALD, LEFT, y + 5, Math.max(5, WIDTH * Math.min(1, line.bar)), 5, 2.5);
      y -= 12;
    } else y -= 4;
  }

  pages.forEach((commands, index) => {
    const label = `Página ${index + 1} de ${pages.length}`;
    commands.push(`${RULE} rg ${LEFT} 42 ${WIDTH} 0.7 re f`,
      `${GRAY} rg BT /F1 8.5 Tf ${LEFT} 28 Td (${escape('Da Família Lanches · DFL Entregas')}) Tj ET`,
      `${GRAY} rg BT /F1 8.5 Tf ${(LEFT + WIDTH - measure(label, 'F1', 8.5)).toFixed(1)} 28 Td (${escape(label)}) Tj ET`);
  });

  const objects: string[] = [];
  const add = (object: string) => { objects.push(object); return objects.length; };
  const catalog = add('');
  const tree = add('');
  const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const jpeg = atob(PDF_LOGO.jpeg);
  const logo = add(`<< /Type /XObject /Subtype /Image /Width ${PDF_LOGO.width} /Height ${PDF_LOGO.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n${jpeg}\nendstream`);
  const ids = pages.map(commands => {
    const stream = commands.join('\n') + '\n';
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${regular} 0 R /FB ${bold} 0 R >> /XObject << /Logo ${logo} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${ids.map(id => id + ' 0 R').join(' ')}] /Count ${ids.length} >>`;
  // Cada caractere é um byte (WinAnsi), então as posições do índice são exatas.
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((item, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${item}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(n => `${String(n).padStart(10, '0')} 00000 n `).join('\n')}\n`;
  return pdf + `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
}

/** No Android compartilha o arquivo; no navegador baixa. */
export async function exportTextReportPdf(fileName: string, title: string, lines: readonly ReportLine[]): Promise<'shared' | 'downloaded'> {
  const pdf = buildTextReportPdf(title, lines);
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({ directory: Directory.Cache, path: fileName, data: btoa(pdf) });
    await Share.share({ title, files: [saved.uri], dialogTitle: 'Enviar relatório' });
    return 'shared';
  }
  const url = URL.createObjectURL(new Blob([Uint8Array.from(pdf, char => char.charCodeAt(0))], { type: 'application/pdf' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = fileName;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
