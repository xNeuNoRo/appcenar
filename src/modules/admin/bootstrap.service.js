import { z } from 'zod';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { AdminService } from './admin.service.js';

const schema = z.object({
  ADMIN_NAME: z.string().trim().min(1).max(80),
  ADMIN_LAST_NAME: z.string().trim().min(1).max(80),
  ADMIN_NATIONAL_ID: z
    .string()
    .trim()
    .regex(/^(?:\d{11}|\d{3}-\d{7}-\d)$/)
    .transform((value) => value.replaceAll('-', '')),
  ADMIN_EMAIL: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  ADMIN_USERNAME: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,64}$/),
  ADMIN_PASSWORD: z.string().min(8).max(128),
});

/** @param {Record<string, string | undefined>} source */
export function parseBootstrapAdmin(source) {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new Error(
      'Configuración inválida: ' +
        result.error.issues.map((issue) => issue.path.join('.')).join(', '),
    );
  }
  const env = result.data;
  return {
    name: env.ADMIN_NAME,
    lastName: env.ADMIN_LAST_NAME,
    nationalId: env.ADMIN_NATIONAL_ID,
    email: env.ADMIN_EMAIL,
    username: env.ADMIN_USERNAME,
    password: env.ADMIN_PASSWORD,
  };
}

/**
 * Operación explícita de aprovisionamiento, no se ejecuta al arrancar.
 * Debe ejecutarse una sola vez por operador, antes de exponer el servicio.
 * No sobrescribe ni reactiva una cuenta existente.
 *
 * @param {import('./admin.service.js').AdministratorInput} input
 */
export async function bootstrapAdministrator(input) {
  if (await User.exists({ role: USER_ROLE.ADMIN })) return false;
  await AdminService.create(input);
  return true;
}
