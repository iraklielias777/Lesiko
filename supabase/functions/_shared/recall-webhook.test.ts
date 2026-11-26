import assert from 'node:assert/strict';
import { normalizeGeorgianMobile, occurredAt, signRecallBody } from './recall-webhook.ts';

Deno.test('signature is hex HMAC-SHA256 of `${timestamp}.${body}`', async () => {
  const body = JSON.stringify({ event_id: 'lesiko-co_x-1', type: 'checkout.started' });
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode('whsec_test'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`1700000000.${body}`)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.equal(await signRecallBody('whsec_test', '1700000000', body), expected);
  assert.match(expected, /^[0-9a-f]{64}$/);
});

Deno.test('Georgian mobiles normalise to +9955XXXXXXXX; anything else is not callable', () => {
  for (const raw of ['555 12 34 56', '+995 555 123 456', '995555123456', '00995555123456', '0555123456', '(555)-123-456']) {
    assert.equal(normalizeGeorgianMobile(raw), '+995555123456', raw);
  }
  for (const raw of ['', '322123456', '+1 415 555 0100', '55512345', 12345]) {
    assert.equal(normalizeGeorgianMobile(raw), null, String(raw));
  }
});

Deno.test('occurred_at carries an explicit offset', () => {
  assert.equal(occurredAt(new Date('2026-11-26T10:00:00.000Z')), '2026-11-26T10:00:00.000+00:00');
});
