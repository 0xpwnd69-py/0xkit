import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { Worker } from 'node:worker_threads';

const require = createRequire(import.meta.url);
const Kit = require('../kit.js');

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

test('JSON format, minify, sort and errors', () => {
  const fmt = Kit.formatJson('{"b":1,"a":{"d":2,"c":[3,4]}}', { sortKeys: true });
  assert.equal(fmt.ok, true);
  assert.deepEqual(Object.keys(JSON.parse(fmt.value)), ['a', 'b']);
  assert.deepEqual(Object.keys(JSON.parse(fmt.value).a), ['c', 'd']);
  assert.match(fmt.value, /\n  /);
  assert.equal(Kit.minifyJson(fmt.value).value, '{"a":{"c":[3,4],"d":2},"b":1}');
  assert.equal(Kit.formatJson('{nope}').ok, false);
  assert.equal(Kit.formatJson('').ok, false);
});

test('Base64 handles UTF-8 and URL-safe alphabet', () => {
  const text = '0xPwnd — नमस्ते 🚀';
  const enc = Kit.encodeBase64(text);
  assert.equal(enc.ok, true);
  assert.equal(Kit.decodeBase64(enc.value).value, text);
  const url = Kit.encodeBase64('a?b>c~d', { urlSafe: true });
  assert.equal(/[+/=]/.test(url.value), false);
  assert.equal(Kit.decodeBase64(url.value, { urlSafe: true }).value, 'a?b>c~d');
  assert.equal(Kit.decodeBase64('***not-base64***').ok, false);
  assert.equal(Kit.decodeBase64('abcde').ok, false);
  assert.equal(Kit.encodeBase64('').value, '');
});

test('URL encoding and decoding', () => {
  assert.equal(Kit.encodeUrl('a b&c=d?').value, 'a%20b%26c%3Dd%3F');
  assert.equal(Kit.decodeUrl('a%20b%26c').value, 'a b&c');
  assert.equal(Kit.encodeUrl('https://a.test/x y?q=1', false).value, 'https://a.test/x%20y?q=1');
  assert.equal(Kit.decodeUrl('%E0%A4%A').ok, false);
});

test('Hashes match known vectors', async () => {
  const sha256 = await Kit.hashText('abc', 'SHA-256');
  assert.equal(sha256.value, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const all = await Kit.hashAll('abc');
  assert.equal(all.ok, true);
  assert.equal(all.value['sha-1'], 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(all.value['sha-256'], sha256.value);
  assert.equal(all.value['sha-384'].length, 96);
  assert.equal(all.value['sha-512'].length, 128);
});

test('JWT decoder reads header, payload and time claims', () => {
  const token = [b64url({ alg: 'HS256', typ: 'JWT' }), b64url({ sub: '0xPwnd', iat: 1700000000, exp: 2000000000 }), 'sig'].join('.');
  const now = 1800000000 * 1000;
  const res = Kit.decodeJwt(token, now);
  assert.equal(res.ok, true);
  assert.equal(res.value.header.alg, 'HS256');
  assert.equal(res.value.payload.sub, '0xPwnd');
  assert.equal(res.value.expired, false);
  assert.equal(res.value.claims.exp.iso, new Date(2000000000 * 1000).toISOString());
  const expired = Kit.decodeJwt(token, 2100000000 * 1000);
  assert.equal(expired.value.expired, true);
  assert.equal(Kit.decodeJwt('only.two').ok, false);
  const badPayload = [b64url({ alg: 'none' }), 'bm90LWpzb24', 'x'].join('.');
  assert.equal(Kit.decodeJwt(badPayload).ok, false);
});

test('UUID v4 format, version and uniqueness', () => {
  const ids = Kit.generateUuids(25);
  assert.equal(ids.length, 25);
  assert.equal(new Set(ids).size, 25);
  for (const id of ids) {
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
  assert.match(Kit.generateUuids(3, true)[0], /^[0-9A-F-]+$/);
  assert.equal(Kit.generateUuids(99999).length, 1000);
});

test('Password generator honors options and entropy', () => {
  const res = Kit.generatePassword({ length: 32, symbols: false, digits: true, excludeAmbiguous: true });
  assert.equal(res.ok, true);
  assert.equal(res.value.length, 32);
  assert.match(res.value, /^[A-Za-z0-9]+$/);
  assert.equal(/[Il1O0o]/.test(res.value), false);
  const onlyDigits = Kit.generatePassword({ lower: false, upper: false, symbols: false, digits: true, length: 16 });
  assert.match(onlyDigits.value, /^\d{16}$/);
  assert.equal(Kit.generatePassword({ lower: false, upper: false, digits: false, symbols: false }).ok, false);
  const pool = Kit.passwordAlphabet({ lower: true, upper: true, digits: true, symbols: true });
  assert.equal(pool.length, 26 + 26 + 10 + 25);
  assert.equal(Kit.entropyBits(20, 94), 131.1);
  assert.equal(Kit.passwordStrength(30).label, 'Weak');
  assert.equal(Kit.passwordStrength(60).label, 'Fair');
  assert.equal(Kit.passwordStrength(90).label, 'Strong');
  assert.equal(Kit.passwordStrength(140).label, 'Elite');
});

test('Timestamp conversion accepts seconds, millis and dates', () => {
  const now = Date.UTC(2026, 0, 2);
  const sec = Kit.convertTimestamp('1767225600', now);
  assert.equal(sec.ok, true);
  assert.equal(sec.value.iso, '2026-01-01T00:00:00.000Z');
  assert.equal(sec.value.unixSeconds, 1767225600);
  assert.equal(sec.value.unixMillis, 1767225600000);
  assert.equal(sec.value.relative, '1 day ago');
  const ms = Kit.convertTimestamp('1767225600000', now);
  assert.equal(ms.value.unixMillis, 1767225600000);
  assert.equal(Kit.convertTimestamp('2026-01-01T00:00:00Z', now).value.unixSeconds, 1767225600);
  assert.equal(Kit.convertTimestamp('not a date').ok, false);
  assert.equal(Kit.convertTimestamp('').ok, false);
  assert.equal(Kit.relativeTime(now, now), 'just now');
  assert.equal(Kit.relativeTime(now + 2 * 86400000, now), 'in 2 days');
});

test('Regex tester returns matches, groups and errors', () => {
  const r = Kit.runRegex('(\\w+)@(\\w+)\\.com', 'g', 'a@b.com c@d.com');
  assert.equal(r.ok, true);
  assert.equal(r.value.count, 2);
  assert.equal(r.value.matches[0].match, 'a@b.com');
  assert.deepEqual(r.value.matches[0].groups, ['a', 'b']);
  assert.equal(r.value.matches[1].index, 8);
  const one = Kit.runRegex('\\d+', '', 'abc 123 def 456');
  assert.equal(one.value.count, 1);
  const zero = Kit.runRegex('x*', 'g', 'ab');
  assert.equal(zero.ok, true);
  assert.ok(zero.value.count >= 3);
  assert.equal(Kit.runRegex('(', 'g', 'x').ok, false);
  const named = Kit.runRegex('(?<user>[a-z]+)', 'g', 'hi there');
  assert.equal(named.value.matches[0].named.user, 'hi');
});

test('Regex tester advances across whole code points after empty Unicode matches', () => {
  const unicode = Kit.runRegex('(?=)', 'gu', '😀x');
  assert.deepEqual(unicode.value.matches.map((match) => match.index), [0, 2, 3]);
  assert.equal(unicode.value.truncated, false);
  const units = Kit.runRegex('(?=)', 'g', '😀x');
  assert.deepEqual(units.value.matches.map((match) => match.index), [0, 1, 2, 3]);
});

test('Regex worker receives values as data and separates matches from highlights', { timeout: 2000 }, async (t) => {
  const worker = new Worker(`
    const { parentPort } = require('node:worker_threads');
    const self = { postMessage: (data) => parentPort.postMessage(data) };
    ${Kit.regexWorkerSource()}
    parentPort.on('message', (data) => self.onmessage({ data }));
  `, { eval: true });
  t.after(() => worker.terminate());

  worker.postMessage({ pattern: '(?<number>\\d+)', flags: '', text: 'a1 b22' });
  const [{ result, highlight }] = await once(worker, 'message');
  assert.equal(result.value.count, 1);
  assert.deepEqual(result.value.matches[0].named, { number: '1' });
  assert.deepEqual(highlight.map((match) => match.match), ['1', '22']);

  worker.postMessage({ pattern: '(', flags: 'g', text: 'test' });
  const [invalid] = await once(worker, 'message');
  assert.equal(invalid.result.ok, false);
});

test('Case converter supports all modes', () => {
  const input = 'hello world_from fooBar';
  assert.equal(Kit.convertCase(input, 'upper'), 'HELLO WORLD_FROM FOOBAR');
  assert.equal(Kit.convertCase(input, 'lower'), 'hello world_from foobar');
  assert.equal(Kit.convertCase(input, 'title'), 'Hello World From Foo Bar');
  assert.equal(Kit.convertCase(input, 'camel'), 'helloWorldFromFooBar');
  assert.equal(Kit.convertCase(input, 'pascal'), 'HelloWorldFromFooBar');
  assert.equal(Kit.convertCase(input, 'snake'), 'hello_world_from_foo_bar');
  assert.equal(Kit.convertCase(input, 'kebab'), 'hello-world-from-foo-bar');
  assert.equal(Kit.convertCase(input, 'constant'), 'HELLO_WORLD_FROM_FOO_BAR');
  assert.equal(Kit.convertCase(input, 'dot'), 'hello.world.from.foo.bar');
  assert.equal(Kit.convertCase('myHTTPServer', 'snake'), 'my_http_server');
  assert.equal(Kit.convertCase('', 'camel'), '');
});

test('Line diff produces LCS edits and stats', () => {
  const res = Kit.diffLines('a\nb\nc\nd', 'a\nx\nc\nd\ne');
  assert.equal(res.ok, true);
  assert.deepEqual(res.value.stats, { added: 2, removed: 1, unchanged: 3 });
  assert.deepEqual(res.value.ops, [
    { type: 'equal', line: 'a' },
    { type: 'del', line: 'b' },
    { type: 'add', line: 'x' },
    { type: 'equal', line: 'c' },
    { type: 'equal', line: 'd' },
    { type: 'add', line: 'e' },
  ]);
  assert.equal(Kit.diffLines('same', 'same').value.stats.added, 0);
  assert.equal(Kit.diffLines('', '').value.stats.unchanged, 1);
});

test('Base converter works with BigInt values', () => {
  assert.equal(Kit.convertBase('255', 10, 16).value, 'ff');
  assert.equal(Kit.convertBase('0xff', 16, 10).value, '255');
  assert.equal(Kit.convertBase('11111111', 2, 10).value, '255');
  assert.equal(Kit.convertBase('255', 10, 2).value, '11111111');
  assert.equal(Kit.convertBase('-255', 10, 16).value, '-ff');
  assert.equal(Kit.convertBase('zz', 36, 10).value, '1295');
  assert.equal(Kit.convertBase('4294967296', 10, 16).value, '100000000');
  assert.equal(Kit.convertBase('0', 10, 2).value, '0');
  assert.equal(Kit.convertBase('102', 2, 10).ok, false);
  assert.equal(Kit.convertBase('10', 1, 10).ok, false);
  assert.equal(Kit.convertBase('', 10, 2).ok, false);
});

test('Color studio parses, converts and scores contrast', () => {
  const info = Kit.colorInfo('#22d3ee');
  assert.equal(info.ok, true);
  assert.equal(info.value.rgb, 'rgb(34, 211, 238)');
  assert.equal(info.value.hex, '#22d3ee');
  assert.match(info.value.hsl, /^hsl\(\d+, \d+%, \d+%\)$/);
  assert.equal(Kit.colorInfo('#fff').value.hex, '#ffffff');
  assert.equal(Kit.colorInfo('rgb(255, 0, 0)').value.hex, '#ff0000');
  assert.equal(Kit.colorInfo('rgb(255, 0, 0)').value.hsl, 'hsl(0, 100%, 50%)');
  assert.equal(Kit.colorInfo('hsl(0, 100%, 50%)').value.hex, '#ff0000');
  const blackWhite = Kit.contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 });
  assert.ok(Math.abs(blackWhite - 21) < 1e-6);
  assert.equal(Kit.colorInfo('#ffffff').value.onWhite.wcag.label, 'Fail');
  assert.equal(Kit.colorInfo('#000000').value.onBlack.wcag.label, 'Fail');
  assert.equal(Kit.colorInfo('#000000').value.onWhite.wcag.aaa, true);
  assert.equal(Kit.colorInfo('rgb(300, 0, 0)').ok, false);
  assert.equal(Kit.colorInfo('nope!').ok, false);
});

test('Text stats counts words, lines, bytes and read time', () => {
  const stats = Kit.textStats('Hello world. This is 0xKit!\n\nSecond paragraph here.');
  assert.equal(stats.words, 8);
  assert.equal(stats.lines, 3);
  assert.equal(stats.paragraphs, 2);
  assert.equal(stats.sentences, 3);
  assert.equal(stats.charsNoSpaces, stats.chars - (String('Hello world. This is 0xKit!\n\nSecond paragraph here.').match(/\s/g) || []).length);
  assert.equal(stats.bytes, 51);
  assert.ok(stats.readingMinutes > 0);
  const empty = Kit.textStats('');
  assert.equal(empty.words, 0);
  assert.equal(empty.lines, 0);
  assert.equal(empty.sentences, 0);
  assert.equal(empty.bytes, 0);
});
