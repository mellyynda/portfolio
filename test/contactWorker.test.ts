import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact } from '../worker/src/contact.ts';

const body = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ name: 'Ada Lovelace', email: 'ada@example.com', message: 'Hi Melinda, would you like to chat?', website: '', elapsed: 5000, lang: 'sv', ...over });
const env = { RESEND_API_KEY: 're_test', CONTACT_TO: 'owner@example.com' };
const notLimited = async () => false;

function fakeFetch(status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response('{}', { status });
  };
  return { fn, calls };
}

test('sends a valid message through Resend with reply-to set to the visitor', async () => {
  const f = fakeFetch();
  const out = await handleContact(body(), env, notLimited, f.fn);
  assert.equal(out.status, 200);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://api.resend.com/emails');
  assert.equal((f.calls[0].init.headers as Record<string, string>).authorization, 'Bearer re_test');
  const sent = JSON.parse(String(f.calls[0].init.body));
  assert.deepEqual(sent.to, ['owner@example.com']);
  assert.equal(sent.reply_to, 'ada@example.com');
  assert.equal(sent.from, 'Portfolio contact <onboarding@resend.dev>');
  assert.match(sent.subject, /Ada Lovelace/);
  assert.match(sent.text, /Hi Melinda/);
  assert.match(sent.text, /Page language: sv/);
});

test('silently drops honeypot and too-fast submissions without sending', async () => {
  for (const over of [{ website: 'http://spam' }, { elapsed: 200 }, { elapsed: undefined }, { elapsed: 'soon' }]) {
    const f = fakeFetch();
    let limitedCalled = false;
    const out = await handleContact(body(over), env, async () => ((limitedCalled = true), false), f.fn);
    assert.equal(out.status, 200, JSON.stringify(over));
    assert.equal(f.calls.length, 0);
    assert.equal(limitedCalled, false);
  }
});

test('rejects malformed bodies and invalid fields with 400', async () => {
  for (const raw of ['', 'not json', '[]', 'null', '"x"', 'x'.repeat(20_000)]) {
    const out = await handleContact(raw, env, notLimited, fakeFetch().fn);
    assert.equal(out.status, 400, raw.slice(0, 20));
  }
  const out = await handleContact(body({ email: 'nope' }), env, notLimited, fakeFetch().fn);
  assert.equal(out.status, 400);
  assert.deepEqual(out.body.fields, { email: 'invalidEmail' });
});

test('rate limit returns 429 and does not send', async () => {
  const f = fakeFetch();
  const out = await handleContact(body(), env, async () => true, f.fn);
  assert.equal(out.status, 429);
  assert.equal(f.calls.length, 0);
});

test('mock mode never calls Resend and can simulate failures', async () => {
  const f = fakeFetch();
  const mock = { MOCK: 'true' };
  assert.equal((await handleContact(body(), mock, notLimited, f.fn)).status, 200);
  assert.equal((await handleContact(body({ message: 'please mock:fail now' }), mock, notLimited, f.fn)).status, 502);
  assert.equal((await handleContact(body({ message: 'please mock:rate now' }), mock, notLimited, f.fn)).status, 429);
  assert.equal(f.calls.length, 0);
});

test('reports a server error when Resend fails or is not configured', async () => {
  assert.equal((await handleContact(body(), env, notLimited, fakeFetch(422).fn)).status, 502);
  assert.equal((await handleContact(body(), {}, notLimited, fakeFetch().fn)).status, 503);
  const throwing = async () => {
    throw new Error('network');
  };
  assert.equal((await handleContact(body(), env, notLimited, throwing)).status, 502);
});
