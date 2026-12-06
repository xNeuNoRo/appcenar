/**
 * Transporte Nodemailer limitado a los correos de cuenta en texto plano.
 * No transmite errores del proveedor (pueden contener datos privados).
 *
 * @param {string} apiKey
 * @param {typeof fetch} fetcher
 * @returns {import('nodemailer').Transport<{messageId: string}>}
 */
export function createResendTransport(apiKey, fetcher = fetch) {
  if (!apiKey) throw new Error('Configuración inválida: RESEND_API_KEY');

  /** @param {import('nodemailer').SendMailOptions} data */
  async function deliver(data) {
    const { from, to, subject, text } = data;
    if (
      typeof from !== 'string' ||
      typeof to !== 'string' ||
      typeof subject !== 'string' ||
      typeof text !== 'string'
    ) {
      throw new Error('Mensaje de cuenta inválido');
    }

    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('No se pudo enviar el correo');
    }

    const result = await response.json();
    if (typeof result?.id !== 'string' || !result.id) {
      throw new Error('Respuesta de correo inválida');
    }
    return { messageId: result.id };
  }

  return {
    name: 'Resend HTTPS',
    version: '1.0.0',
    send(mail, callback) {
      void deliver(mail.data).then(
        (info) => callback(null, info),
        () => callback(new Error('No se pudo enviar el correo')),
      );
    },
  };
}
