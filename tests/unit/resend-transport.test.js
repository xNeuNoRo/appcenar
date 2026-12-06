import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { test, vi } from 'vitest';
import { parseEnvironment } from '../../src/config/environment.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';
import { createAccountMailer } from '../../src/infrastructure/mail/mailer.js';
import { createResendTransport } from '../../src/infrastructure/mail/resend-transport.js';

const config = parseEnvironment({
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://127.0.0.1:27017',
  SESSION_SECRET: 'a'.repeat(32),
  APP_BASE_URL: 'https://appcenar.example.test',
  MAIL_TRANSPORT: 'resend',
  RESEND_API_KEY: 'test-key',
  MAIL_FROM: 'no-reply@example.test',
  LOG_LEVEL: 'silent',
});

test('Nodemailer envía activación y recuperación a la API HTTPS sin SMTP', async () => {
  /** @type {Request[]} */
  const requests = [];
  /** @type {typeof fetch} */
  const fetcher = async (input, init) => {
    requests.push(new Request(input, init));
    return Response.json({ id: 'test-id' });
  };
  const mailer = createAccountMailer(config, createLogger(config), fetcher);
  await mailer.sendActivation('client@example.test', 'activation-token');
  await mailer.sendReset('client@example.test', 'reset-token');
  assert.equal(requests.length, 2);

  for (const [index, request] of requests.entries()) {
    assert.equal(request.url, 'https://api.resend.com/emails');
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.get('Authorization'), 'Bearer test-key');
    assert.equal(request.redirect, 'error');
    const message = await request.json();
    assert.equal(message.from, 'AppCenar <no-reply@example.test>');
    assert.deepEqual(message.to, ['client@example.test']);
    const pattern =
      index === 0 ? /activate\?token=activation-token/ : /reset-password\?token=reset-token/;
    assert.match(message.text, pattern);
  }
});

test('el transporte rechaza errores HTTP sin propagar datos del proveedor', async () => {
  const fetcher = vi.fn(async () => Response.json({ message: 'private' }, { status: 429 }));
  const transport = nodemailer.createTransport(createResendTransport('test-key', fetcher));
  await assert.rejects(
    transport.sendMail({
      from: 'no-reply@example.test',
      to: 'client@example.test',
      subject: 'Prueba',
      text: 'Mensaje',
    }),
    /^Error: No se pudo enviar el correo$/,
  );
  assert.equal(fetcher.mock.calls.length, 1);
});
