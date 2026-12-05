import { loadEnvironment } from '../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/mongoose.js';
import { User } from '../src/modules/users/user.model.js';
import {
  bootstrapAdministrator,
  parseBootstrapAdmin,
} from '../src/modules/admin/bootstrap.service.js';

try {
  const config = loadEnvironment();
  const input = parseBootstrapAdmin(process.env);
  await connectDatabase(config);
  await User.init();
  const created = await bootstrapAdministrator(input);
  console.log(
    created
      ? 'Administrador inicial creado.'
      : 'Ya existe un administrador; no se modificó ninguna cuenta.',
  );
} catch (error) {
  console.error(
    error instanceof Error && error.message.startsWith('Configuración inválida:')
      ? error.message
      : 'No se pudo aprovisionar el administrador.',
  );
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
