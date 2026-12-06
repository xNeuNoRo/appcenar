import dotenv from 'dotenv';
import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'qa', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z
    .string()
    .trim()
    .regex(/^mongodb(?:\+srv)?:\/\//),
  SESSION_SECRET: z.string().min(32),
  APP_BASE_URL: z.url().optional(),
  MAIL_TRANSPORT: z.enum(['smtp', 'resend']).default('smtp'),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.email().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const databaseNames = Object.freeze({
  development: 'appcenar_development',
  qa: 'appcenar_qa',
  production: 'appcenar_production',
});

/**
 * Valida la configuración sin exponer valores sensibles en los errores.
 * La base se determina por entorno, nunca por el nombre incluido en la URI.
 *
 * @param {Record<string, string | undefined>} source
 */
export function parseEnvironment(source) {
  const result = environmentSchema.safeParse(source);

  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error('Configuración inválida: ' + keys.join(', '));
  }

  const env = result.data;
  const production = env.NODE_ENV === 'production';
  const baseUrl = new URL(env.APP_BASE_URL ?? 'http://localhost:' + env.PORT);

  if (
    !['http:', 'https:'].includes(baseUrl.protocol) ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash ||
    baseUrl.pathname !== '/' ||
    (production &&
      (baseUrl.protocol !== 'https:' ||
        !env.APP_BASE_URL ||
        !env.MAIL_FROM))
  ) {
    throw new Error('Configuración inválida: APP_BASE_URL o MAIL_FROM');
  }
  if (env.MAIL_TRANSPORT === 'resend' && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
    throw new Error('Configuración inválida: RESEND_API_KEY, MAIL_FROM');
  }
  if (
    env.MAIL_TRANSPORT === 'smtp' &&
    production &&
    (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASSWORD)
  ) {
    throw new Error('Configuración inválida: SMTP');
  }
  if (env.MAIL_TRANSPORT === 'smtp' && Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
    throw new Error('Configuración inválida: SMTP_USER, SMTP_PASSWORD');
  }

  return Object.freeze({
    environment: env.NODE_ENV,
    port: env.PORT,
    mongodbUri: env.MONGODB_URI,
    databaseName: databaseNames[env.NODE_ENV],
    sessionSecret: env.SESSION_SECRET,
    logLevel: env.LOG_LEVEL,
    trustProxy: env.TRUST_PROXY,
    secureCookies: production,
    baseUrl: baseUrl.origin,
    mail: {
      transport: env.MAIL_TRANSPORT,
      resendApiKey: env.RESEND_API_KEY,
      host: env.SMTP_HOST ?? '127.0.0.1',
      port: env.SMTP_PORT ?? 1025,
      secure: env.SMTP_SECURE === 'true',
      requireTLS: production && env.SMTP_SECURE !== 'true',
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      from: env.MAIL_FROM ?? 'appcenar@example.test',
    },
  });
}

/** @typedef {ReturnType<typeof parseEnvironment>} AppConfig */

/**
 * Carga .env y, para QA, .env.qa. Las variables inyectadas externamente
 * tienen precedencia sobre los archivos.
 */
export function loadEnvironment() {
  const mode = process.env.NODE_ENV ?? 'development';
  dotenv.config({ path: mode === 'qa' ? ['.env.qa', '.env'] : '.env', quiet: true });
  return parseEnvironment(process.env);
}
