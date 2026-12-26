import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/** Relatório em PDF gerado no próprio aparelho: sem janela do navegador e sem rede. */
export type ReportLine = { text: string; strong?: boolean; right?: string; heading?: boolean; /** Participação de 0 a 1, desenhada como barra fina. */ bar?: number };

const ascii = (value: string) => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/[^\x20-\x7e]/g, '-');
const escape = (value: string) => ascii(value).replace(/([\\()])/g, '\\$1');
const wrap = (value: string, limit: number) => {
  const words = ascii(value).split(/\s+/).filter(Boolean).flatMap(word => word.match(new RegExp(`.{1,${limit}}`, 'g')) || []);
  return words.reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 <= limit) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
    return lines;
  }, []);
};

export function buildTextReportPdf(title: string, lines: readonly ReportLine[]): string {
  const pages: string[][] = [[]];
  let y = 780;
  const put = (font: string, size: number, x: number, text: string) => pages[pages.length - 1].push(`0.1 0.14 0.2 rg BT /${font} ${size} Tf ${x} ${y} Td (${escape(text)}) Tj ET`);
  const rect = (color: string, x: number, top: number, width: number, height: number) => pages[pages.length - 1].push(`${color} rg ${x} ${top} ${width.toFixed(1)} ${height} re f`);
  // Faixa de identidade DFL no topo da primeira página.
  rect('0.06 0.45 0.32', 0, 822, 595, 20);
  put('FB', 16, 42, title);
  y -= 30;
  for (const line of lines) {
    if (line.heading) { if (y < 90) { pages.push([]); y = 800; } y -= 8; put('FB', 12, 42, line.text); rect('0.06 0.45 0.32', 42, y - 6, 511, 1); y -= 22; continue; }
    for (const [index, part] of (wrap(line.text, line.right ? 60 : 90).entries())) {
      if (y < 50) { pages.push([]); y = 800; }
      put(line.strong ? 'FB' : 'F1', 10, 42, part);
      if (index === 0 && line.right) put(line.strong ? 'FB' : 'F1', 10, 380, line.right);
      y -= 15;
    }
    if (typeof line.bar === 'number' && y > 50) { rect('0.89 0.91 0.93', 42, y + 6, 511, 4); if (line.bar > 0) rect('0.06 0.62 0.45', 42, y + 6, 511 * Math.min(1, line.bar), 4); y -= 8; }
    y -= 3;
  }
  const objects: string[] = [];
  const add = (object: string) => { objects.push(object); return objects.length; };
  const catalog = add('');
  const tree = add('');
  const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const ids = pages.map(commands => {
    const stream = commands.join('\n') + '\n';
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${regular} 0 R /FB ${bold} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${ids.map(id => id + ' 0 R').join(' ')}] /Count ${ids.length} >>`;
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
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = fileName;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
