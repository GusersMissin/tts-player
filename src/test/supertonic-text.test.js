const test = require('node:test');
const assert = require('node:assert');
const { preprocess, chunkText, detectLang, toIds } = require('../engines/supertonic-text');

// 기대값은 공식 Python 패키지(supertonic 1.3.1)의 출력과 같다
test('preprocess는 Python 패키지와 같은 결과를 낸다', () => {
  assert.strictEqual(preprocess('끝맺음 없음', 'ko'), '<ko>끝맺음 없음.</ko>'.normalize('NFKD'));
  assert.strictEqual(preprocess('Dr. Kim said hi! Then Mr. Lee left.  Ok?', 'en'),
    '<en>Dr. Kim said hi! Then Mr. Lee left. Ok?</en>');
  assert.strictEqual(preprocess('e.g., this @ home', 'en'), '<en>for example, this at home.</en>');
  assert.strictEqual(preprocess('abc ,def .', 'en'), '<en>abc,def.</en>');
  assert.strictEqual(preprocess("''중복''", 'ko'), `<ko>'중복'</ko>`.normalize('NFKD'));
});

test('preprocess는 이모지와 장식 기호를 지우고 따옴표·대시를 바꾼다', () => {
  assert.strictEqual(preprocess('좋아요 😀 “따옴표” — 대시 ♥', 'ko'), '<ko>좋아요 "따옴표" - 대시.</ko>'.normalize('NFKD'));
});

test('preprocess는 한글을 자모로 분해한다 (NFKD)', () => {
  const out = preprocess('가', null);
  assert.deepStrictEqual([...out].map((c) => c.codePointAt(0)), [0x1100, 0x1161, 0x2e]);
});

test('chunkText는 문단과 문장 경계에서 나누고 maxLen을 넘기지 않는다', () => {
  const text = '첫 문장입니다. 두 번째 문장입니다. 세 번째 문장입니다.\n\n새 문단입니다.';
  const chunks = chunkText(text, 15);
  assert.deepStrictEqual(chunks, ['첫 문장입니다.', '두 번째 문장입니다.', '세 번째 문장입니다.', '새 문단입니다.']);
  assert.deepStrictEqual(chunkText(text, 300), ['첫 문장입니다. 두 번째 문장입니다. 세 번째 문장입니다.', '새 문단입니다.']);
});

test('chunkText는 약어 뒤에서 나누지 않는다', () => {
  assert.deepStrictEqual(chunkText('Mr. Kim went home. He slept.', 20), ['Mr. Kim went home.', 'He slept.']);
});

test('detectLang은 글자 종류로 언어를 고른다', () => {
  assert.strictEqual(detectLang('안녕 hello'), 'ko');
  assert.strictEqual(detectLang('こんにちは'), 'ja');
  assert.strictEqual(detectLang('hello'), 'en');
  assert.strictEqual(detectLang('123'), 'na');
});

test('toIds는 모르는 글자를 빼고 알려준다', () => {
  const indexer = new Array(128).fill(-1);
  indexer['a'.codePointAt(0)] = 5;
  indexer['.'.codePointAt(0)] = 7;
  assert.deepStrictEqual(toIds('a漢.', indexer), { ids: [5, 7], dropped: ['漢'] });
});
