'use strict';
/**
 * VO-6 core: text preparation for speech synthesis.
 * Pure functions only — no DOM, no network — so the same code runs in
 * Node (CLI, tests, MCP) and in the browser studio.
 */

const PROFILES = {
  narrator:    { rate: 0.95, pitch: 1.0,  volume: 1,   description: 'Steady audiobook narration' },
  news:        { rate: 1.08, pitch: 0.95, volume: 1,   description: 'Brisk, neutral news reading' },
  storyteller: { rate: 0.9,  pitch: 1.1,  volume: 1,   description: 'Warm, expressive story voice' },
  teacher:     { rate: 0.85, pitch: 1.0,  volume: 1,   description: 'Slow and clear for lessons' },
  calm:        { rate: 0.8,  pitch: 0.9,  volume: 0.9, description: 'Soft, unhurried, for meditation or sleep' },
  energetic:   { rate: 1.2,  pitch: 1.15, volume: 1,   description: 'Fast and bright for ads and intros' },
  announcer:   { rate: 1.0,  pitch: 0.8,  volume: 1,   description: 'Deep, formal announcements' },
};

const ABBREVIATIONS = [
  [/\bDr\./g, 'Doctor'], [/\bMr\./g, 'Mister'], [/\bMrs\./g, 'Missus'],
  [/\bMs\./g, 'Miss'], [/\bProf\./g, 'Professor'], [/\bSr\./g, 'Senior'],
  [/\bJr\./g, 'Junior'], [/\be\.g\./gi, 'for example'], [/\bi\.e\./gi, 'that is'],
  [/\betc\./gi, 'et cetera'], [/\bvs\./gi, 'versus'], [/\bapprox\./gi, 'approximately'],
  [/\bNo\.\s*(?=\d)/g, 'number '], [/\bSt\./g, 'Street'], [/\bAve\./g, 'Avenue'],
];

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten',
  'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['', '', 'twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];

function intToWords(n) {
  if (n < 0) return 'minus ' + intToWords(-n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + intToWords(n % 100) : '');
  if (n < 1000000) return intToWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + intToWords(n % 1000) : '');
  if (n < 1000000000) return intToWords(Math.floor(n / 1000000)) + ' million' + (n % 1000000 ? ' ' + intToWords(n % 1000000) : '');
  if (n < 1000000000000) return intToWords(Math.floor(n / 1000000000)) + ' billion' + (n % 1000000000 ? ' ' + intToWords(n % 1000000000) : '');
  return String(n);
}

function numberToWords(raw) {
  const clean = raw.replace(/,/g, '');
  if (clean.includes('.')) {
    const [whole, frac] = clean.split('.');
    return intToWords(parseInt(whole, 10)) + ' point ' +
      frac.split('').map(d => ONES[Number(d)]).join(' ');
  }
  return intToWords(parseInt(clean, 10));
}

const ORDINAL_SUFFIX = { one: 'first', two: 'second', three: 'third', five: 'fifth',
  eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function ordinalToWords(n) {
  const words = intToWords(n);
  const parts = words.split(/([\s-])/);
  const last = parts[parts.length - 1];
  if (ORDINAL_SUFFIX[last]) parts[parts.length - 1] = ORDINAL_SUFFIX[last];
  else if (last.endsWith('y')) parts[parts.length - 1] = last.slice(0, -1) + 'ieth';
  else parts[parts.length - 1] = last + 'th';
  return parts.join('');
}

/** Rewrite text so a speech engine reads it the way a person would. */
function normalizeText(text) {
  let t = String(text == null ? '' : text);
  // URLs and emails: speak the host / local part, not every slash.
  t = t.replace(/https?:\/\/([^\s/]+)(?:\/\S*)?/gi, (_, host) => host.replace(/^www\./, ''));
  t = t.replace(/([\w.+-]+)@([\w-]+(?:\.[\w-]+)+)/g, '$1 at $2');
  // Clock times before bare numbers, or the colon is read aloud.
  t = t.replace(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?\b/gi, (m, h, min, sec, ampm) => {
    const hour = Number(h), minute = Number(min);
    if (hour > 23 || minute > 59 || (sec && Number(sec) > 59)) return m;
    if (ampm && (hour < 1 || hour > 12)) return m;
    let spoken = intToWords(hour);
    if (minute === 0) spoken += " o'clock";
    else if (minute < 10) spoken += ' oh ' + intToWords(minute);
    else spoken += ' ' + intToWords(minute);
    if (sec && Number(sec)) spoken += ' and ' + intToWords(Number(sec)) + ' seconds';
    if (ampm) spoken += ' ' + ampm.toLowerCase().split('').join(' ');
    return spoken;
  });
  // Currency and percent before bare numbers.
  const money = (n, one, many) => numberToWords(n) + ' ' + (parseFloat(n.replace(/,/g, '')) === 1 ? one : many);
  t = t.replace(/\$([\d,]+(?:\.\d+)?)/g, (_, n) => money(n, 'dollar', 'dollars'));
  t = t.replace(/€([\d,]+(?:\.\d+)?)/g, (_, n) => money(n, 'euro', 'euros'));
  t = t.replace(/£([\d,]+(?:\.\d+)?)/g, (_, n) => money(n, 'pound', 'pounds'));
  t = t.replace(/([\d,]+(?:\.\d+)?)\s*%/g, (_, n) => numberToWords(n) + ' percent');
  t = t.replace(/\b(\d{1,3})(?:st|nd|rd|th)\b/gi, (_, n) => ordinalToWords(parseInt(n, 10)));
  // A leading minus is part of the number, not punctuation: "-5 degrees".
  t = t.replace(/(?<![\w])-([\d,]+(?:\.\d+)?)/g, (_, n) => 'minus ' + numberToWords(n));
  t = t.replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d+\.\d+\b|\b\d+\b/g, m => numberToWords(m));
  for (const [re, rep] of ABBREVIATIONS) t = t.replace(re, rep);
  t = t.replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ');
  t = t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' '); // emoji / dingbats
  t = t.replace(/[ \t]+/g, ' ').replace(/\s+([,.!?;:।])/g, '$1').trim();
  return t;
}

const SCRIPTS = [
  [/[\u0980-\u09FF]/, 'bn', 'Bengali'], [/[\u0900-\u097F]/, 'hi', 'Hindi'],
  [/[\u0600-\u06FF]/, 'ar', 'Arabic'], [/[\u4E00-\u9FFF]/, 'zh', 'Chinese'],
  [/[\u3040-\u309F]/, 'ja', 'Japanese'], [/[\u30A0-\u30FF]/, 'ja', 'Japanese'],
  [/[\uAC00-\uD7AF]/, 'ko', 'Korean'], [/[\u0400-\u04FF]/, 'ru', 'Russian'],
  [/[\u0370-\u03FF]/, 'el', 'Greek'], [/[\u0590-\u05FF]/, 'he', 'Hebrew'],
  [/[\u0E00-\u0E7F]/, 'th', 'Thai'], [/[\u0B80-\u0BFF]/, 'ta', 'Tamil'],
  [/[\u0C00-\u0C7F]/, 'te', 'Telugu'], [/[A-Za-z]/, 'en', 'English'],
];

/** Dominant script of the text, as a BCP-47-ish language code. */
function detectLanguage(text) {
  const counts = new Map();
  for (const ch of String(text || '')) {
    for (const [re, code, name] of SCRIPTS) {
      if (re.test(ch)) {
        const cur = counts.get(code) || { code, name, count: 0 };
        cur.count++; counts.set(code, cur);
        break;
      }
    }
  }
  if (!counts.size) return { code: 'en', name: 'English', scripts: [] };
  const ranked = [...counts.values()].sort((a, b) => b.count - a.count);
  return { code: ranked[0].code, name: ranked[0].name, scripts: ranked };
}

const SENTENCE_END = /(?<=[.!?।…])\s+|\n{2,}/;

/** Split long text into speakable chunks (engines stall on very long input). */
function chunkText(text, maxChars = 180) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const sentences = clean.split(SENTENCE_END).map(s => s.trim()).filter(Boolean);
  const chunks = [];
  let current = '';
  const push = () => { if (current.trim()) chunks.push(current.trim()); current = ''; };
  for (const sentence of sentences) {
    const pieces = sentence.length <= maxChars ? [sentence] : splitLong(sentence, maxChars);
    for (const piece of pieces) {
      if (current && (current + ' ' + piece).length > maxChars) push();
      current = current ? current + ' ' + piece : piece;
    }
  }
  push();
  return chunks;
}

function splitLong(sentence, maxChars) {
  const clauses = sentence.split(/(?<=[,;:—–-])\s+/);
  const out = [];
  let current = '';
  for (const clause of clauses) {
    if (clause.length > maxChars) {
      if (current) { out.push(current); current = ''; }
      let rest = clause;
      while (rest.length > maxChars) {
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut < maxChars * 0.4) cut = maxChars;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) current = rest;
    } else if (current && (current + ' ' + clause).length > maxChars) {
      out.push(current); current = clause;
    } else {
      current = current ? current + ' ' + clause : clause;
    }
  }
  if (current) out.push(current);
  return out.filter(Boolean);
}

/**
 * Parse inline direction markup into segments:
 *   [pause=600ms]  [rate=1.2]  [pitch=0.9]  [voice=Name]  [profile=calm]
 * Directions apply to the text that follows until changed.
 */
function parseMarkup(text) {
  const segments = [];
  let state = { rate: null, pitch: null, voice: null, profile: null };
  const parts = String(text || '').split(/(\[(?:pause|rate|pitch|voice|profile)=[^\]]+\])/i);
  let pendingPause = 0;
  for (const part of parts) {
    const m = part.match(/^\[(pause|rate|pitch|voice|profile)=([^\]]+)\]$/i);
    if (m) {
      const key = m[1].toLowerCase(), value = m[2].trim();
      if (key === 'pause') {
        const ms = /([\d.]+)\s*(ms|s)?/i.exec(value);
        if (ms) pendingPause += parseFloat(ms[1]) * ((ms[2] || 'ms').toLowerCase() === 's' ? 1000 : 1);
      } else if (key === 'rate' || key === 'pitch') {
        const v = parseFloat(value);
        if (Number.isFinite(v)) state[key] = Math.min(2, Math.max(0.5, v));
      } else if (key === 'voice') state.voice = value;
      else if (key === 'profile' && PROFILES[value.toLowerCase()]) state.profile = value.toLowerCase();
      continue;
    }
    const clean = part.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    segments.push({ text: clean, pauseBeforeMs: pendingPause, ...state });
    pendingPause = 0;
  }
  if (pendingPause && segments.length) segments[segments.length - 1].pauseAfterMs = pendingPause;
  return segments;
}

/** Words per minute at rate 1.0, by language family (CJK counts characters). */
function baseWpm(lang) {
  if (lang === 'zh' || lang === 'ja') return 320; // chars/min
  if (lang === 'ko') return 160;
  if (lang === 'bn' || lang === 'hi' || lang === 'ar') return 140;
  return 155;
}

function segmentSeconds(segment, profileName = 'narrator') {
  const profile = PROFILES[segment.profile || profileName] || PROFILES.narrator;
  const rate = (segment.rate || profile.rate);
  const lang = detectLanguage(segment.text).code;
  const units = (lang === 'zh' || lang === 'ja')
    ? segment.text.replace(/\s/g, '').length
    : segment.text.split(/\s+/).filter(Boolean).length;
  const speech = (units / (baseWpm(lang) * rate)) * 60;
  const sentencePauses = (segment.text.match(/[.!?।]/g) || []).length * 0.35;
  const commaPauses = (segment.text.match(/[,;:]/g) || []).length * 0.15;
  return speech + sentencePauses + commaPauses +
    ((segment.pauseBeforeMs || 0) + (segment.pauseAfterMs || 0)) / 1000;
}

function estimateSeconds(segments, profileName) {
  return segments.reduce((sum, s) => sum + segmentSeconds(s, profileName), 0);
}

function scriptStats(text, profileName = 'narrator') {
  const raw = String(text || '');
  const segments = parseMarkup(raw);
  const spoken = segments.map(s => s.text).join(' ');
  const lang = detectLanguage(spoken);
  const words = spoken.split(/\s+/).filter(Boolean).length;
  const sentences = (spoken.match(/[.!?।]+/g) || []).length;
  return {
    characters: raw.length,
    spokenCharacters: spoken.length,
    words, sentences, segments: segments.length,
    language: lang.code, languageName: lang.name,
    estimatedSeconds: Math.round(estimateSeconds(segments, profileName) * 10) / 10,
    chunks: chunkText(normalizeText(spoken)).length,
  };
}

/** Deterministic script lint: things that make synthesis sound wrong. */
function validateScript(text) {
  const warnings = [];
  const raw = String(text || '');
  if (!raw.trim()) return [{ level: 'error', message: 'Script is empty.' }];
  const segments = parseMarkup(raw);
  for (const seg of segments) {
    for (const sentence of seg.text.split(SENTENCE_END)) {
      const words = sentence.split(/\s+/).filter(Boolean).length;
      if (words > 40) warnings.push({ level: 'warn', message: `Very long sentence (${words} words) — add punctuation so the voice can breathe: "${sentence.slice(0, 60)}…"` });
    }
  }
  const caps = raw.match(/\b[A-Z]{4,}\b/g) || [];
  if (caps.length) warnings.push({ level: 'warn', message: `ALL-CAPS words may be spelled out letter by letter: ${[...new Set(caps)].slice(0, 5).join(', ')}` });
  if (/https?:\/\//.test(raw)) warnings.push({ level: 'info', message: 'URLs are shortened to their host name when spoken.' });
  if (/\d/.test(raw)) warnings.push({ level: 'info', message: 'Numbers are expanded to words before speaking (English rules).' });
  const lang = detectLanguage(raw);
  if (lang.scripts.length > 1 && lang.scripts[1].count > 20) {
    warnings.push({ level: 'warn', message: `Mixed scripts detected (${lang.scripts.map(s => s.name).join(' + ')}) — one voice may mispronounce the other language.` });
  }
  const unknownTags = raw.match(/\[(?!(?:pause|rate|pitch|voice|profile)=)[a-z]+=[^\]]+\]/gi) || [];
  for (const tag of unknownTags) warnings.push({ level: 'warn', message: `Unknown direction ${tag} will be read aloud.` });
  return warnings;
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Export segments as SSML for cloud TTS engines that accept it. */
function toSSML(text, { profile = 'narrator', lang } = {}) {
  const segments = parseMarkup(text);
  const language = lang || detectLanguage(segments.map(s => s.text).join(' ')).code;
  const body = segments.map(seg => {
    const p = PROFILES[seg.profile || profile] || PROFILES.narrator;
    const rate = Math.round((seg.rate || p.rate) * 100);
    const pitch = Math.round(((seg.pitch || p.pitch) - 1) * 100);
    const breakTag = seg.pauseBeforeMs ? `<break time="${Math.round(seg.pauseBeforeMs)}ms"/>` : '';
    const voiceOpen = seg.voice ? `<voice name="${escapeXml(seg.voice)}">` : '';
    const voiceClose = seg.voice ? '</voice>' : '';
    const breakAfter = seg.pauseAfterMs ? `<break time="${Math.round(seg.pauseAfterMs)}ms"/>` : '';
    return `${breakTag}${voiceOpen}<prosody rate="${rate}%" pitch="${pitch >= 0 ? '+' : ''}${pitch}%">${escapeXml(normalizeText(seg.text))}</prosody>${voiceClose}${breakAfter}`;
  }).join('\n  ');
  return `<speak version="1.1" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${language}">\n  ${body}\n</speak>\n`;
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000);
  const s = Math.floor(ms % 60000 / 1000), milli = ms % 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(milli, 3)}`;
}

/** Timed subtitle cues aligned to the estimated narration. */
function toSRT(text, { profile = 'narrator', maxChars = 90 } = {}) {
  const segments = parseMarkup(text);
  const cues = [];
  let clock = 0;
  for (const seg of segments) {
    clock += (seg.pauseBeforeMs || 0) / 1000;
    for (const chunk of chunkText(seg.text, maxChars)) {
      const dur = Math.max(1, segmentSeconds({ ...seg, text: chunk, pauseBeforeMs: 0 }, profile));
      cues.push({ start: clock, end: clock + dur, text: chunk });
      clock += dur;
    }
    clock += (seg.pauseAfterMs || 0) / 1000;
  }
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
}

/**
 * Pick the best voice for a language from a speechSynthesis-style list:
 * exact name > exact lang tag > same primary language > default > first.
 */
function pickVoice(voices, lang = 'en', preferredName = null) {
  if (!voices || !voices.length) return null;
  if (preferredName) {
    const byName = voices.find(v => v.name.toLowerCase() === preferredName.toLowerCase()) ||
      voices.find(v => v.name.toLowerCase().includes(preferredName.toLowerCase()));
    if (byName) return byName;
  }
  const want = String(lang).toLowerCase().replace('_', '-');
  const primary = want.split('-')[0];
  return voices.find(v => (v.lang || '').toLowerCase().replace('_', '-') === want) ||
    voices.find(v => (v.lang || '').toLowerCase().startsWith(primary + '-')) ||
    voices.find(v => (v.lang || '').toLowerCase() === primary) ||
    voices.find(v => v.default) || voices[0];
}

/** Flatten a script into an ordered utterance queue ready to speak. */
function buildQueue(text, { profile = 'narrator', voices = [], lang, maxChars = 180 } = {}) {
  const segments = parseMarkup(text);
  const language = lang || detectLanguage(segments.map(s => s.text).join(' ')).code;
  const queue = [];
  for (const seg of segments) {
    const p = PROFILES[seg.profile || profile] || PROFILES.narrator;
    const voice = pickVoice(voices, language, seg.voice);
    const chunks = chunkText(normalizeText(seg.text), maxChars);
    chunks.forEach((chunk, i) => {
      queue.push({
        text: chunk,
        lang: language,
        voiceName: voice ? voice.name : (seg.voice || null),
        rate: seg.rate || p.rate,
        pitch: seg.pitch || p.pitch,
        volume: p.volume,
        pauseBeforeMs: i === 0 ? (seg.pauseBeforeMs || 0) : 0,
      });
    });
  }
  return queue;
}

module.exports = {
  PROFILES, normalizeText, detectLanguage, chunkText, parseMarkup,
  segmentSeconds, estimateSeconds, scriptStats, validateScript,
  toSSML, toSRT, pickVoice, buildQueue, intToWords, ordinalToWords,
};
