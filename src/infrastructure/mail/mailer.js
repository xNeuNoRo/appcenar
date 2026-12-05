import nodemailer from 'nodemailer';

/**
 * @typedef {object} AccountMailer
 * @property {(email: string, token: string) => Promise<void>} sendActivation
 * @property {(email: string, token: string) => Promise<void>} sendReset
 */

/**
 * El transporte no imprime destinatarios, enlaces ni errores SMTP.
 * Si falla, el token queda vigente y se puede solicitar otro enlace.
 *
 * @param {import('../../config/environment.js').AppConfig} config
 * @param {import('pino').Logger} logger
 * @returns {AccountMailer}
 */
export function createAccountMailer(config, logger) {
  const settings = config.mail;
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: settings.requireTLS,
    auth: settings.user ? { user: settings.user, pass: settings.password ?? '' } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });

  /** @param {string} email @param {string} token @param {'activation' | 'reset'} kind */
  async function send(email, token, kind) {
    const activation = kind === 'activation';
    const link = new URL(activation ? '/activate' : '/reset-password', config.baseUrl);
    link.searchParams.set('token', token);

    try {
      await transport.sendMail({
        from: settings.from,
        to: email,
        subject: activation
          ? 'Activa tu cuenta de AppCenar'
          : 'Restablece tu contraseña de AppCenar',
        text: [
          activation
            ? 'Activa tu cuenta con este enlace (válido por 24 horas):'
            : 'Cambia tu contraseña con este enlace (válido por 30 minutos):',
          link.toString(),
          'Si no solicitaste este mensaje, puedes ignorarlo.',
        ].join('\n\n'),
      });
    } catch {
      logger.warn({ kind }, 'No se pudo entregar el correo de cuenta');
    }
  }

  return {
    sendActivation: (email, token) => send(email, token, 'activation'),
    sendReset: (email, token) => send(email, token, 'reset'),
  };
}

/** @param {import('express').Request} req @returns {AccountMailer} */
export function getAccountMailer(req) {
  return req.app.locals.accountMailer;
}
