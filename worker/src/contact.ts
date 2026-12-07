import { MIN_FILL_MS, validateContact, type ContactInput } from '../../src/lib/contact.ts';

export interface ContactEnv {
  MOCK?: string;
  RESEND_API_KEY?: string;
  /** Where messages go. With Resend's onboarding sender this must be the Resend account's own address. */
  CONTACT_TO?: string;
  CONTACT_FROM?: string;
}

export type ContactOutcome = { status: number; body: Record<string, unknown> };
type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const MAX_BODY = 16_000;
const DEFAULT_FROM = 'Portfolio contact <onboarding@resend.dev>';

function emailText(v: ContactInput, lang: string): string {
  return [`From: ${v.name} <${v.email}>`, `Page language: ${lang}`, '', v.message, '', '—', 'Sent from the contact form on mellyynda.github.io/portfolio. Reply to this email to answer.'].join('\n');
}

async function sendWithResend(env: ContactEnv, v: ContactInput, lang: string, fetchFn: Fetch): Promise<boolean> {
  const res = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.CONTACT_FROM || DEFAULT_FROM,
      to: [env.CONTACT_TO],
      reply_to: v.email,
      subject: `Portfolio: message from ${v.name}`.slice(0, 150),
      text: emailText(v, lang),
    }),
  });
  if (!res.ok) console.error('resend failed', res.status);
  return res.ok;
}

/**
 * Handles a POST /contact body. Bots that fill the honeypot or submit too fast get a fake success.
 * `limited` runs only for real, valid submissions so typos don't use up a visitor's quota.
 */
export async function handleContact(raw: string, env: ContactEnv, limited: () => Promise<boolean>, fetchFn: Fetch = fetch): Promise<ContactOutcome> {
  let data: Record<string, unknown>;
  try {
    if (raw.length > MAX_BODY) throw new Error('too large');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    data = parsed as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: 'Invalid request' } };
  }

  const elapsed = Number(data.elapsed);
  if ((typeof data.website === 'string' && data.website.trim()) || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) {
    return { status: 200, body: { ok: true } };
  }

  const result = validateContact(data);
  if (!result.ok) return { status: 400, body: { error: 'Invalid request', fields: result.errors } };
  const lang = data.lang === 'sv' ? 'sv' : 'en';
  const v = result.value;

  if (await limited()) return { status: 429, body: { error: 'Too many requests. Try again later.' } };

  if (env.MOCK === 'true') {
    if (v.message.includes('mock:fail')) return { status: 502, body: { error: 'Could not send the message' } };
    if (v.message.includes('mock:rate')) return { status: 429, body: { error: 'Too many requests. Try again later.' } };
    console.log('[mock] contact message not sent', { name: v.name, email: v.email, lang, length: v.message.length });
    return { status: 200, body: { ok: true, mock: true } };
  }

  if (!env.RESEND_API_KEY || !env.CONTACT_TO) {
    console.error('contact not configured: RESEND_API_KEY or CONTACT_TO missing');
    return { status: 503, body: { error: 'Could not send the message' } };
  }
  try {
    return (await sendWithResend(env, v, lang, fetchFn)) ? { status: 200, body: { ok: true } } : { status: 502, body: { error: 'Could not send the message' } };
  } catch (err) {
    console.error('resend failed', err instanceof Error ? err.message : 'unknown');
    return { status: 502, body: { error: 'Could not send the message' } };
  }
}
