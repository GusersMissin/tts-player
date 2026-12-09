// Supertonic 입력 텍스트 처리.
// 공식 Python 패키지(supertonic 1.3.1)의 core.UnicodeProcessor / utils.chunk_text 를 옮긴 것.
// Ported from supertonic-py, Copyright (c) 2025 Supertone Inc., MIT License.
// See THIRD_PARTY_NOTICES.md.

const EMOJI = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;

const SYMBOL_REPLACEMENTS = [
  ['–', '-'], ['‑', '-'], ['—', '-'], ['¯', ' '], ['_', ' '],
  ['“', '"'], ['”', '"'], ['‘', "'"], ['’', "'"], ['´', "'"],
  ['`', "'"], ['[', ' '], [']', ' '], ['|', ' '], ['/', ' '], ['#', ' '], ['→', ' '], ['←', ' '],
];
const SPECIAL_SYMBOLS = /[♥☆♡©\\]/g;
const ABBREVIATIONS = [['@', ' at '], ['e.g.,', 'for example, '], ['i.e.,', 'that is, ']];
const PUNCT_SPACING = [[/ ,/g, ','], [/ \./g, '.'], [/ !/g, '!'], [/ \?/g, '?'], [/ ;/g, ';'], [/ :/g, ':'], [/ '/g, "'"]];
const DUPLICATE_QUOTES = /(["'`])\1+/g;
const ENDING_PUNCT = /[.!?;:,'")\]}…。」』】〉》›»]$/u;

const SENTENCE_SPLIT = new RegExp(
  '(?<!Mr\\.)(?<!Mrs\\.)(?<!Ms\\.)(?<!Dr\\.)(?<!Prof\\.)(?<!Sr\\.)(?<!Jr\\.)(?<!Ph\\.D\\.)' +
  '(?<!etc\\.)(?<!e\\.g\\.)(?<!i\\.e\\.)(?<!vs\\.)(?<!Inc\\.)(?<!Ltd\\.)(?<!Co\\.)(?<!Corp\\.)' +
  '(?<!St\\.)(?<!Ave\\.)(?<!Blvd\\.)(?<!\\b[A-Z]\\.)(?<=[.!?])\\s+',
);

const LANGUAGES = ['en', 'ko', 'ja', 'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr', 'hi', 'hr',
  'hu', 'id', 'it', 'lt', 'lv', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'tr', 'uk', 'vi', 'na'];

function preprocess(text, lang) {
  let t = text.normalize('NFKD');
  t = t.replace(EMOJI, '');
  for (const [from, to] of SYMBOL_REPLACEMENTS) t = t.split(from).join(to);
  t = t.replace(SPECIAL_SYMBOLS, '');
  for (const [from, to] of ABBREVIATIONS) t = t.split(from).join(to);
  for (const [re, to] of PUNCT_SPACING) t = t.replace(re, to);
  t = t.replace(DUPLICATE_QUOTES, '$1');
  t = t.replace(/\s+/g, ' ').trim();
  if (!ENDING_PUNCT.test(t)) t += '.';
  return lang ? `<${lang}>${t}</${lang}>` : t;
}

// 문단 → 문장 단위로 나눈 뒤 maxLen 이하로 묶는다
function chunkText(text, maxLen = 300) {
  const chunks = [];
  for (const paragraph of text.trim().split(/\n\s*\n+/)) {
    let current = '';
    for (const sentence of paragraph.trim().split(SENTENCE_SPLIT)) {
      const s = sentence.trim();
      if (!s) continue;
      if (current.length + s.length + 1 <= maxLen) {
        current += (current ? ' ' : '') + s;
      } else {
        if (current) chunks.push(current.trim());
        current = s;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks;
}

// 'auto' 일 때 글자 종류로 언어를 고른다
function detectLang(text) {
  if (/[가-힣ᄀ-ᇿ㄰-㆏]/.test(text)) return 'ko';
  if (/[぀-ヿ]/.test(text)) return 'ja';
  if (/[a-zA-Z]/.test(text)) return 'en';
  return 'na';
}

// 전처리한 텍스트를 모델 입력 id 로 바꾼다. 모델이 모르는 글자는 빼고, 뺀 글자를 돌려준다
function toIds(processed, indexer) {
  const ids = [];
  const dropped = new Set();
  for (const ch of processed) {
    const cp = ch.codePointAt(0);
    const id = cp < indexer.length ? indexer[cp] : -1;
    if (id === -1) dropped.add(ch);
    else ids.push(id);
  }
  return { ids, dropped: [...dropped] };
}

module.exports = { preprocess, chunkText, detectLang, toIds, LANGUAGES };
