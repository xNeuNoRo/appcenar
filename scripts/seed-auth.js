import { loadEnvironment } from '../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/mongoose.js';
import { User } from '../src/modules/users/user.model.js';
import { USER_ROLE } from '../src/modules/users/user.constants.js';
import { hashPassword } from '../src/modules/auth/password.js';

const config = loadEnvironment();

if (config.environment !== 'development') {
  throw new Error('El demo de autenticación solo admite development.');
}

const password = 'DemoCenar!2026';

try {
  await connectDatabase(config);
  await User.init();
  for (const role of Object.values(USER_ROLE)) {
    const username = role.toLowerCase() + '.demo';
    if (await User.exists({ username })) {
      console.log(username + ': ya existe; no se modifica.');
      continue;
    }

    await User.create({
      username,
      email: username + '@example.test',
      name: 'Demo ' + role,
      role,
      active: true,
      passwordHash: await hashPassword(password),
    });
    console.log(username + ': creado.');
  }
  console.log('Contraseña de las cuentas demo nuevas: ' + password);
} catch {
  console.error('No se pudieron preparar las cuentas de demostración.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
