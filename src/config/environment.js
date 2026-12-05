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

  return Object.freeze({
    environment: env.NODE_ENV,
    port: env.PORT,
    mongodbUri: env.MONGODB_URI,
    databaseName: databaseNames[env.NODE_ENV],
    sessionSecret: env.SESSION_SECRET,
    logLevel: env.LOG_LEVEL,
    trustProxy: env.TRUST_PROXY,
    secureCookies: env.NODE_ENV === 'production',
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
