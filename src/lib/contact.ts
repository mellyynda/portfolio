// Contact form validation, shared by the browser dialog and the Worker so both enforce the same rules.

export const CONTACT_LIMITS = { name: 100, email: 254, message: 4000 } as const;
export const MIN_MESSAGE_LENGTH = 10;
/** Submissions faster than this after the dialog opened are treated as bots and silently dropped. */
export const MIN_FILL_MS = 1500;

export type ContactField = 'name' | 'email' | 'message';
export type ContactInput = Record<ContactField, string>;
export type ContactError = 'required' | 'tooLong' | 'tooShort' | 'invalidEmail';
export type ContactResult = { ok: true; value: ContactInput } | { ok: false; errors: Partial<Record<ContactField, ContactError>> };

const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[^\s@<>()[\]",;:\\.]{2,}$/;

/** Single line: no control characters (including newlines, so nothing can be injected into email headers). */
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Multi-line: keep newlines and tabs, drop other control characters. */
const multiLine = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim();

export function validateContact(raw: unknown): ContactResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const str = (k: string) => (typeof obj[k] === 'string' ? (obj[k] as string) : '');
  const value: ContactInput = { name: oneLine(str('name')), email: oneLine(str('email')), message: multiLine(str('message')) };
  const errors: Partial<Record<ContactField, ContactError>> = {};

  if (!value.name) errors.name = 'required';
  else if (value.name.length > CONTACT_LIMITS.name) errors.name = 'tooLong';

  if (!value.email) errors.email = 'required';
  else if (value.email.length > CONTACT_LIMITS.email) errors.email = 'tooLong';
  else if (!EMAIL_RE.test(value.email)) errors.email = 'invalidEmail';

  if (!value.message) errors.message = 'required';
  else if (value.message.length < MIN_MESSAGE_LENGTH) errors.message = 'tooShort';
  else if (value.message.length > CONTACT_LIMITS.message) errors.message = 'tooLong';

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
