// Transcript parsing. Output segments: {id, start, end, speaker, text} with times in seconds (or null).
// Supported: WebVTT, SRT, bracket format "[00:01:02] NAR: text" (kit/06), plain text (one segment per paragraph).

const TS = /(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?/;

export function parseTime(s) {
  const m = TS.exec(String(s || ''));
  if (!m) return null;
  const [, h, mi, se, ms] = m;
  return (Number(h || 0) * 3600) + Number(mi) * 60 + Number(se) + (ms ? Number(ms.padEnd(3, '0')) / 1000 : 0);
}

function splitSpeaker(text) {
  const m = /^\s*(?:<v\s+([^>]+)>|([A-ZÀ-Ýa-zà-ÿ][\wÀ-ÿ .'-]{0,30}):\s)(.*)$/s.exec(text);
  if (!m) return { speaker: '', text: text.trim() };
  return { speaker: (m[1] || m[2]).trim(), text: m[3].replace(/<\/v>/g, '').trim() };
}

function cueBlocks(text) {
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter((l) => l.trim());
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const body = lines.slice(i + 1).join(' ').trim();
    if (!body) continue;
    out.push({ start: parseTime(a), end: parseTime(b), ...splitSpeaker(body) });
  }
  return out;
}

export function detectFormat(text, filename = '') {
  if (/\.vtt$/i.test(filename) || /^﻿?WEBVTT/.test(text)) return 'vtt';
  if (/\.srt$/i.test(filename) || /^\s*\d+\s*\n\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->/m.test(text)) return 'srt';
  if (/^\s*\[\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\s*\]/m.test(text)) return 'bracket';
  return 'plain';
}

export function parseTranscript(text, filename = '') {
  const fmt = detectFormat(text, filename);
  let segs;
  if (fmt === 'vtt' || fmt === 'srt') segs = cueBlocks(text);
  else if (fmt === 'bracket') {
    segs = [];
    for (const line of text.replace(/\r/g, '').split('\n')) {
      const m = /^\s*\[\s*([\d:.,]+)\s*\]\s*(.*)$/.exec(line);
      if (m) segs.push({ start: parseTime(m[1]), end: null, ...splitSpeaker(m[2]) });
      else if (line.trim() && segs.length) segs[segs.length - 1].text += ' ' + line.trim();
    }
    for (let i = 0; i < segs.length - 1; i++) segs[i].end = segs[i + 1].start;
  } else {
    segs = text.replace(/\r/g, '').split(/\n\s*\n|\n(?=[A-ZÀ-Ý]{2,10}:\s)/).map((p) => p.trim()).filter(Boolean)
      .map((p) => ({ start: null, end: null, ...splitSpeaker(p.replace(/\n/g, ' ')) }));
  }
  return { format: fmt, segments: segs.filter((s) => s.text).map((s, i) => ({ id: `s${i + 1}`, ...s })) };
}

export function segmentsToVtt(segments) {
  const t = (x) => {
    const v = Math.max(0, Number(x) || 0);
    const h = Math.floor(v / 3600); const m = Math.floor((v % 3600) / 60); const s = v % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
  };
  return 'WEBVTT\n\n' + segments.map((s) => `${s.id}\n${t(s.start)} --> ${t(s.end ?? s.start)}\n${s.speaker ? `<v ${s.speaker}>` : ''}${s.text}\n`).join('\n');
}
