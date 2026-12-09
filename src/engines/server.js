// HTTP TTS 서버. POST {url} {"text", "user"} → audio/wav
const TIMEOUT_MS = 120_000;

async function synthesize(text, { url, user }) {
  if (!url) throw new Error('서버 주소가 비어 있습니다. 설정에서 입력하세요.');
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, user: user || 'tts-player' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    // undici 는 실제 원인을 cause(때로는 AggregateError 의 errors[0])에 담는다
    const cause = err.cause?.errors?.[0] || err.cause;
    const reason = err.name === 'TimeoutError' ? '응답 시간 초과' : (cause?.code || cause?.message || err.message);
    throw new Error(`서버에 연결할 수 없습니다 (${reason})`);
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    throw new Error(`서버 오류 ${res.status}: ${detail}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

module.exports = { synthesize };
