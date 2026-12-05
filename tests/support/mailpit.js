import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

/**
 * Busca por destinatario único para no depender del orden de otros workers.
 * Nunca sigue una URL externa: devuelve el enlace de texto para la prueba.
 *
 * @param {string} email
 * @param {'activate' | 'reset-password'} path
 */
export async function latestAccountLink(email, path) {
  const url = new URL('http://127.0.0.1:8025/view/latest.txt');
  url.searchParams.set('query', 'to:' + email);
  const pattern = new RegExp('https?://[^\\s]+/' + path + '\\?token=[a-f0-9]{64}');

  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (response.ok) {
      const match = pattern.exec(await response.text());
      if (match) return new URL(match[0]);
    }
    await delay(100);
  }

  assert.fail('No se recibió el correo esperado en Mailpit.');
}
