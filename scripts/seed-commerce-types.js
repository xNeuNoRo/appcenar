import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { loadEnvironment } from '../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../src/infrastructure/database/mongoose.js';
import { CommerceType } from '../src/modules/commerce-types/commerce-type.model.js';

const config = loadEnvironment();

if (config.environment !== 'development') {
  throw new Error('El demo de tipos solo admite development.');
}

const types = [
  { name: 'Restaurante', description: 'Comidas preparadas y restaurantes.', icon: 'utensils' },
  {
    name: 'Supermercado',
    description: 'Alimentos y artículos del hogar.',
    icon: 'shopping-basket',
  },
  { name: 'Cafetería', description: 'Café, bebidas y meriendas.', icon: 'coffee' },
  { name: 'Farmacia', description: 'Productos de cuidado personal.', icon: 'pill' },
];

try {
  await connectDatabase(config);
  await CommerceType.init();

  for (const type of types) {
    // SVG de confianza incluido en las dependencias, no contenido de usuario.
    const source = await readFile(
      new URL('../node_modules/lucide-static/icons/' + type.icon + '.svg', import.meta.url),
    );
    const icon = await sharp(source, { density: 144 }).webp().toBuffer();
    const now = new Date();
    const result = await CommerceType.updateOne(
      { name: type.name },
      {
        $setOnInsert: {
          name: type.name,
          description: type.description,
          icon,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, setDefaultsOnInsert: true, timestamps: false },
    );
    console.log(type.name + (result.upsertedCount ? ': creado.' : ': ya existe; no se modifica.'));
  }
} catch {
  console.error('No se pudieron preparar los tipos de comercio.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
