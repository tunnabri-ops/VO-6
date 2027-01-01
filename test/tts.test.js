'use strict';
const assert = require('assert');
const tts = require('../src/tts');
const mcp = require('../src/mcp');
const { createServer } = require('../src/server');

let passed = 0, failed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(
    () => { passed++; console.log(`ok - ${name}`); },
    err => { failed++; console.log(`FAIL - ${name}: ${err.message}`); });
}

(async () => {
  await test('numbers expand to words', () => {
    assert.strictEqual(tts.normalizeText('I have 42 apples'), 'I have forty-two apples');
    assert.strictEqual(tts.normalizeText('1,250 people'), 'one thousand two hundred fifty people');
    assert.strictEqual(tts.normalizeText('pi is 3.14'), 'pi is three point one four');
  });
  await test('currency, percent, ordinals', () => {
    assert.strictEqual(tts.normalizeText('It costs $19.99'), 'It costs nineteen point nine nine dollars');
    assert.strictEqual(tts.normalizeText('50% off'), 'fifty percent off');
    assert.strictEqual(tts.normalizeText('the 1st and 23rd'), 'the first and twenty-third');
  });
  await test('abbreviations, urls, emails, emoji', () => {
    assert.strictEqual(tts.normalizeText('Dr. Smith, e.g. this'), 'Doctor Smith, for example this');
    assert.strictEqual(tts.normalizeText('visit https://www.example.com/page'), 'visit example.com');
    assert.strictEqual(tts.normalizeText('mail me at a.b@example.com'), 'mail me at a.b at example.com');
    assert.strictEqual(tts.normalizeText('hello 👋 world'), 'hello world');
  });
  await test('language detection by script', () => {
    assert.strictEqual(tts.detectLanguage('Hello world, this is English').code, 'en');
    assert.strictEqual(tts.detectLanguage('আমি বাংলায় কথা বলি').code, 'bn');
    assert.strictEqual(tts.detectLanguage('مرحبا بالعالم').code, 'ar');
    assert.strictEqual(tts.detectLanguage('こんにちは世界').code, 'ja');
    assert.strictEqual(tts.detectLanguage('你好世界这是一个测试').code, 'zh');
    assert.strictEqual(tts.detectLanguage('').code, 'en');
  });
  await test('chunking respects limit and keeps sentences together', () => {
    const text = 'First sentence here. Second one follows it. Third is last.';
    const chunks = tts.chunkText(text, 45);
    assert.ok(chunks.length >= 2);
    assert.ok(chunks.every(c => c.length <= 45));
    assert.strictEqual(chunks.join(' '), text);
  });
  await test('chunking splits a very long sentence', () => {
    const long = 'word '.repeat(120).trim() + '.';
    const chunks = tts.chunkText(long, 100);
    assert.ok(chunks.length > 3);
    assert.ok(chunks.every(c => c.length <= 100));
  });
  await test('chunking handles Bengali danda', () => {
    const chunks = tts.chunkText('আমি ভালো আছি। তুমি কেমন আছো? ধন্যবাদ।', 20);
    assert.ok(chunks.length >= 2);
  });
  await test('markup parsing: pause, rate, profile, voice', () => {
    const segs = tts.parseMarkup('Hello. [pause=600ms] [rate=1.2] Faster now. [profile=calm] Slow down.');
    assert.strictEqual(segs.length, 3);
    assert.strictEqual(segs[1].pauseBeforeMs, 600);
    assert.strictEqual(segs[1].rate, 1.2);
    assert.strictEqual(segs[2].profile, 'calm');
  });
  await test('markup clamps rate/pitch and ignores unknown profile', () => {
    const segs = tts.parseMarkup('[rate=9] [pitch=0.1] [profile=nope] Hi.');
    assert.strictEqual(segs[0].rate, 2);
    assert.strictEqual(segs[0].pitch, 0.5);
    assert.strictEqual(segs[0].profile, null);
  });
  await test('duration estimate grows with words, shrinks with rate', () => {
    const short = tts.estimateSeconds(tts.parseMarkup('Hello world.'));
    const long = tts.estimateSeconds(tts.parseMarkup('Hello world. '.repeat(20)));
    const fast = tts.estimateSeconds(tts.parseMarkup('[rate=2] ' + 'Hello world. '.repeat(20)));
    assert.ok(long > short * 5);
    assert.ok(fast < long);
    const paused = tts.estimateSeconds(tts.parseMarkup('Hi. [pause=2s] There.'));
    assert.ok(paused >= 2);
  });
  await test('stats report', () => {
    const s = tts.scriptStats('Hello world. This is VO-6 speaking.');
    assert.strictEqual(s.words, 6);
    assert.strictEqual(s.sentences, 2);
    assert.strictEqual(s.language, 'en');
    assert.ok(s.estimatedSeconds > 0);
  });
  await test('validation catches caps, long sentences, unknown tags', () => {
    const warnings = tts.validateScript('THIS IS SHOUTING [volume=2] ok.');
    assert.ok(warnings.some(w => /ALL-CAPS/.test(w.message)));
    assert.ok(warnings.some(w => /Unknown direction/.test(w.message)));
    const long = tts.validateScript('word '.repeat(50).trim() + '.');
    assert.ok(long.some(w => /long sentence/i.test(w.message)));
    assert.strictEqual(tts.validateScript('')[0].level, 'error');
    assert.strictEqual(tts.validateScript('A clean short script.').length, 0);
  });
  await test('SSML export is well-formed and escaped', () => {
    const ssml = tts.toSSML('Tom & Jerry <3 [pause=300ms] [voice=Aria] Hello 42.');
    assert.ok(ssml.startsWith('<speak'));
    assert.ok(ssml.includes('Tom and Jerry'));
    assert.ok(ssml.includes('<break time="300ms"/>'));
    assert.ok(ssml.includes('<voice name="Aria">'));
    assert.ok(ssml.includes('forty-two'));
    assert.ok(!ssml.includes('<3'));
  });
  await test('SRT cues are timed and ordered', () => {
    const srt = tts.toSRT('First line here. [pause=1s] Second line follows after a pause.');
    const blocks = srt.trim().split('\n\n');
    assert.ok(blocks.length >= 2);
    assert.ok(/^1\n00:00:00,000 --> /.test(blocks[0]));
    assert.ok(blocks[1].includes('Second line'));
  });
  await test('voice picking order', () => {
    const voices = [
      { name: 'English US', lang: 'en-US', default: true },
      { name: 'Bangla Voice', lang: 'bn-BD' },
      { name: 'English GB', lang: 'en-GB' },
    ];
    assert.strictEqual(tts.pickVoice(voices, 'bn').name, 'Bangla Voice');
    assert.strictEqual(tts.pickVoice(voices, 'en-GB').name, 'English GB');
    assert.strictEqual(tts.pickVoice(voices, 'fr').name, 'English US'); // default fallback
    assert.strictEqual(tts.pickVoice(voices, 'en', 'bangla').name, 'Bangla Voice');
    assert.strictEqual(tts.pickVoice([], 'en'), null);
  });
  await test('queue building applies profile and markup', () => {
    const q = tts.buildQueue('Hello 42. [rate=1.5] Faster part.', { profile: 'teacher' });
    assert.strictEqual(q.length, 2);
    assert.ok(q[0].text.includes('forty-two'));
    assert.strictEqual(q[0].rate, tts.PROFILES.teacher.rate);
    assert.strictEqual(q[1].rate, 1.5);
  });
  await test('profiles are sane', () => {
    for (const p of Object.values(tts.PROFILES)) {
      assert.ok(p.rate >= 0.5 && p.rate <= 2);
      assert.ok(p.pitch >= 0.5 && p.pitch <= 2);
      assert.ok(p.description.length > 5);
    }
  });
  await test('MCP tools respond', () => {
    const list = mcp.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.strictEqual(list.result.tools.length, 5);
    const call = mcp.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call',
      params: { name: 'analyze_script', arguments: { text: 'Hello world.' } } });
    const payload = JSON.parse(call.result.content[0].text);
    assert.strictEqual(payload.stats.words, 2);
    const bad = mcp.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'nope', arguments: {} } });
    assert.strictEqual(bad.result.isError, true);
  });
  await test('HTTP API: analyze + profiles + studio page', async () => {
    const server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const res = await fetch(base + '/api/analyze', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello 42. [pause=500ms] Bye.', profile: 'news' }) });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(data.queue.length >= 2);
      assert.ok(data.ssml.includes('<speak'));
      assert.ok(data.srt.includes('-->'));
      const profiles = await (await fetch(base + '/api/profiles')).json();
      assert.ok(profiles.narrator);
      const page = await (await fetch(base + '/')).text();
      assert.ok(page.includes('VO-6'));
      const traversal = await fetch(base + '/../src/tts.js');
      assert.strictEqual(traversal.status, 404);
    } finally { server.close(); }
  });

  await test('SSML keeps a trailing pause direction', () => {
    const ssml = tts.toSSML('Hello. [pause=2s]');
    assert.ok(ssml.includes('<break time="2000ms"/>'), ssml);
    assert.ok(ssml.indexOf('Hello.') < ssml.indexOf('<break'), ssml);
  });

  await test('singular currency, negatives and billions read naturally', () => {
    assert.strictEqual(tts.normalizeText('It costs $1'), 'It costs one dollar');
    assert.strictEqual(tts.normalizeText('only \u20ac1 and \u00a32'), 'only one euro and two pounds');
    assert.strictEqual(tts.normalizeText('-5 degrees'), 'minus five degrees');
    assert.strictEqual(tts.normalizeText('2000000000 people'), 'two billion people');
  });

  await test('clock times are spoken, ratios are left alone', () => {
    assert.strictEqual(tts.normalizeText('Meet at 3:30 pm'), 'Meet at three thirty p m');
    assert.strictEqual(tts.normalizeText('at 9:05'), 'at nine oh five');
    assert.strictEqual(tts.normalizeText('at 12:00 am'), "at twelve o'clock a m");
    assert.strictEqual(tts.normalizeText('score 25:99'), 'score twenty-five:ninety-nine');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
})();
