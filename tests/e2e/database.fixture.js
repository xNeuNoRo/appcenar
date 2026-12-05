import { loadEnvironment } from '../../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { User } from '../../src/modules/users/user.model.js';
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';

/**
 * Espera la inicialización de todos los modelos antes de que una prueba
 * pueda cerrar la conexión. Cada worker utiliza únicamente la base QA.
 */
export async function connectQaDatabase() {
  const config = loadEnvironment();

  if (config.environment !== 'qa') {
    throw new Error('Las pruebas E2E requieren el entorno QA.');
  }

  await connectDatabase(config);
  try {
    await Promise.all([User.init(), CommerceType.init()]);
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }
}
