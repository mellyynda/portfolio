import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT_LIMITS, MIN_MESSAGE_LENGTH, validateContact } from '../src/lib/contact.ts';

const valid = () => ({ name: 'Ada Lovelace', email: 'ada@example.com', message: 'Hi Melinda, would you like to chat about a role?' });

test('accepts a valid message and trims whitespace', () => {
  const out = validateContact({ ...valid(), name: '  Ada   Lovelace ', email: ' ada@example.com ' });
  assert.ok(out.ok);
  assert.deepEqual(out.value, { ...valid() });
});

test('strips newlines and control characters from single-line fields', () => {
  const out = validateContact({ ...valid(), name: 'Ada\r\nBcc: spam@example.com', email: 'ada@example.com' });
  assert.ok(out.ok);
  assert.equal(out.value.name, 'Ada Bcc: spam@example.com');
  assert.ok(!/[\r\n]/.test(out.value.name));
});

test('keeps line breaks in the message but drops other control characters', () => {
  const out = validateContact({ ...valid(), message: 'Line one\r\nLine two\u0000\u0007 end' });
  assert.ok(out.ok);
  assert.equal(out.value.message, 'Line one\nLine two end');
});

test('reports a specific error per field', () => {
  const cases: [string, unknown, Record<string, string>][] = [
    ['undefined', undefined, { name: 'required', email: 'required', message: 'required' }],
    ['null', null, { name: 'required', email: 'required', message: 'required' }],
    ['array', [], { name: 'required', email: 'required', message: 'required' }],
    ['wrong types', { name: 1, email: {}, message: [] }, { name: 'required', email: 'required', message: 'required' }],
    ['blank name', { ...valid(), name: '   ' }, { name: 'required' }],
    ['long name', { ...valid(), name: 'a'.repeat(CONTACT_LIMITS.name + 1) }, { name: 'tooLong' }],
    ['no at', { ...valid(), email: 'ada.example.com' }, { email: 'invalidEmail' }],
    ['no tld', { ...valid(), email: 'ada@example' }, { email: 'invalidEmail' }],
    ['spaces', { ...valid(), email: 'ada lovelace@example.com' }, { email: 'invalidEmail' }],
    ['header chars', { ...valid(), email: 'ada@example.com>, x@y.com' }, { email: 'invalidEmail' }],
    ['long email', { ...valid(), email: 'a'.repeat(250) + '@example.com' }, { email: 'tooLong' }],
    ['short message', { ...valid(), message: 'a'.repeat(MIN_MESSAGE_LENGTH - 1) }, { message: 'tooShort' }],
    ['long message', { ...valid(), message: 'a'.repeat(CONTACT_LIMITS.message + 1) }, { message: 'tooLong' }],
  ];
  for (const [label, input, expected] of cases) {
    assert.doesNotThrow(() => validateContact(input), label);
    const out = validateContact(input);
    assert.equal(out.ok, false, label);
    if (!out.ok) assert.deepEqual(out.errors, expected, label);
  }
});

test('accepts limits exactly', () => {
  const out = validateContact({ ...valid(), name: 'a'.repeat(CONTACT_LIMITS.name), message: 'a'.repeat(CONTACT_LIMITS.message) });
  assert.ok(out.ok);
});
