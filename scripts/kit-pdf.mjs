// Builds kit/kit-interviste.pdf (printable, opens on iPad) from the kit Markdown.
// Usage: npm i && npm run kit:pdf   (needs Playwright's Chromium)
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { marked } from 'marked';
const { chromium } = createRequire(import.meta.url)('playwright');
const kit = new URL('../kit/', import.meta.url);
const files = ['00-LEGGIMI.md', '08-guida-prima-intervista.md', '01-protocollo.md', '03-sequenza-sessioni.md', '04-domande-di-approfondimento.md',
  '05-registrazione-e-nomi-file.md', '06-trascrizione-ed-elaborazione.md', '07-formato-conoscenza.md', '09-trasferimento-nell-app.md',
  'modelli/consenso.md', 'modelli/scheda-persona.md', 'modelli/scheda-sessione.md', 'modelli/scheda-conoscenza.md', '02-banca-domande.md'];
let body = '';
for (const f of files) body += `<section>${marked.parse(await readFile(new URL(f, kit), 'utf8'))}</section>`;
const html = `<!DOCTYPE html><html lang="it"><meta charset="utf-8"><title>Kit per interviste</title><style>
body{font:11.5pt/1.45 Georgia,serif;color:#111;margin:0}section{page-break-after:always}h1{font:700 22pt/1.1 sans-serif;color:#1f3b2d}
h2{font:700 14pt sans-serif;color:#1f3b2d;margin-top:18px}h3{font:700 12pt sans-serif}table{border-collapse:collapse;width:100%;font-size:10pt;margin:8px 0}
td,th{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}blockquote{border-left:3px solid #b4501f;margin:8px 0;padding:2px 10px;color:#333}
code{font-size:9.5pt}pre{white-space:pre-wrap;background:#f3f1ec;padding:6px}li{margin:2px 0}</style><body>${body}</body></html>`;
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(html, { waitUntil: 'load' });
await p.pdf({ path: new URL('kit-interviste.pdf', kit).pathname, format: 'A4', margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' },
  displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8pt;width:100%;text-align:center;color:#666">Kit per interviste · <span class="pageNumber"></span>/<span class="totalPages"></span></div>' });
await b.close();
console.log('kit/kit-interviste.pdf');
