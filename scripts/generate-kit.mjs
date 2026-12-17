// Generates kit files from app sources (single source of truth).
// Usage: node scripts/generate-kit.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { AREAS, FOLLOW_UPS } from '../app/js/data/question-bank.js';
import { SESSION_SEQUENCE } from '../app/js/interview.js';
import { EXTRACTION_RULES, QUESTION_RULES, CLEANUP_RULES, STORY_RULES } from '../app/js/prompts.js';

const root = new URL('../kit/', import.meta.url);
const count = AREAS.reduce((n, a) => n + a.questions.length, 0);
const FLAG = { partner: 'se ha un/a compagno/a', children: 'se ha figli', grandchildren: 'se ha nipoti', military: 'se ha fatto il militare', emigrated: 'se è emigrato/a', business: 'se ha avuto un\'attività' };

let md = `# Banca domande\n\n> File generato da \`app/js/data/question-bank.js\` (\`npm run kit\`): modifica lì, non qui.\n\n${count} domande in ${AREAS.length} aree. Le parole tra {graffe} si sostituiscono con i dati della persona (l'app lo fa da sola: {profession} = mestiere, {skill} = sapere pratico, {place} = luogo, {event} = evento storico vissuto, {birthplace} = luogo di nascita, {spouse} = coniuge). Non serve farle tutte: scegline 5–8 per area e **segui le risposte**.\n\nAree: ${AREAS.map((a) => `[${a.title}](#${a.id})`).join(' · ')}\n`;
for (const a of AREAS) {
  md += `\n<a id="${a.id}"></a>\n## ${a.title}${a.sensitive ? ' (delicato: solo se la persona vuole)' : ''}\n_${a.goal}_\n\n`;
  for (const x of a.questions) md += `- **${x.id}** ${x.text}${x.if ? ` _(${x.if.map((f) => FLAG[f]).join(', ')})_` : ''}\n`;
}
md += `\n## Approfondimenti universali\n`;
const LBL = { person: 'Persona nominata', place: 'Luogo', time: 'Tempo', procedure: 'Procedimento', decision: 'Scelta', emotion: 'Emozione', vague: 'Risposta vaga', lesson: 'Lezione', generic: 'Sempre utili' };
for (const [k, v] of Object.entries(FOLLOW_UPS)) md += `- **${LBL[k]}**: ${v.map((t) => t.replaceAll('{x}', '…')).join(' · ')}\n`;
md += `\n## Ordine delle sessioni\n${SESSION_SEQUENCE.map((s) => `${s.n}. ${s.title}: ${s.areas.map((id) => AREAS.find((a) => a.id === id).title).join(', ')}`).join('\n')}\n`;
await writeFile(new URL('02-banca-domande.md', root), md);

await mkdir(new URL('prompt/', root), { recursive: true });
const head = (t) => `# ${t}\n\n> Generato da \`app/js/prompts.js\`. L'app compila da sola contesto e trascrizione; questo testo serve per farlo a mano nell'app Claude.\n\n`;
await writeFile(new URL('prompt/estrarre-conoscenza.md', root), `${head('Prompt: estrarre conoscenza da una trascrizione')}Copia il blocco, poi incolla sotto la trascrizione con un id per segmento (\`[s1 00:00:05] NAR: …\`).\n\n\`\`\`text\n${EXTRACTION_RULES}\n\nCONTESTO\nNarratore: <nome>, nato nel <anno> a <luogo>.\n\nTRASCRIZIONE (id segmento, tempo, parlante, testo)\n<incolla qui>\n\`\`\`\n\nLa risposta (JSON) si incolla nell'app: «Importa risposta». Gli elementi entrano come interpretazione AI da rivedere.\n`);
await writeFile(new URL('prompt/preparare-domande.md', root), `${head('Prompt: preparare domande personalizzate')}\`\`\`text\n${QUESTION_RULES}\n\nPROFILO\n<incolla la scheda persona>\n\nGIÀ RACCOLTO\n<argomenti già trattati>\n\nDA RIPRENDERE\n<punti aperti>\n\nFOCUS DELLA PROSSIMA SESSIONE\n<es. il lavoro di falegname>\nGenera 15-25 domande.\n\`\`\`\n`);
console.log(`kit generated: ${count} questions`);
await writeFile(new URL('prompt/correggere-testo.md', root), `${head('Prompt: correggere la trascrizione automatica')}Funziona con ChatGPT, Gemini o Claude. Copia il blocco, poi incolla sotto la bozza (un id per segmento: \`[R1-s1 00:00:05] NAR: …\`). Copia la risposta (un solo blocco di codice) e incollala nell'app in «Incolla testo corretto».\n\n\`\`\`text\n${CLEANUP_RULES}\n\nCONTESTO\nNarratore: <nome>, nato nel <anno> a <luogo>.\n\nNOMI NOTI (grafia corretta)\n<nomi, luoghi, animali>\n\nBOZZA (id segmento, tempo, parlante, testo)\n<incolla qui>\n\`\`\`\n`);
await writeFile(new URL('prompt/montare-capitolo.md', root), `${head('Prompt: montare un capitolo dalle risposte riviste')}Copia il blocco, poi incolla sotto le frasi con un codice ciascuna (\`[S1R1-s1] testo\`).\n\n\`\`\`text\n${STORY_RULES}\n\nCAPITOLO\n<titolo>\n\nFRASI (codice, testo)\n<incolla qui>\n\`\`\`\n`);
