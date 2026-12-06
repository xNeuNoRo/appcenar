import { MongoClient } from 'mongodb';
import { loadEnvironment } from '../../src/config/environment.js';

/**
 * Los fixtures usan el driver nativo: el servidor ya inicializa los modelos
 * Mongoose. Cada prueba dispone de su propio cliente, sin estado global.
 */
export async function connectQaDatabase() {
  const config = loadEnvironment();

  if (config.environment !== 'qa') {
    throw new Error('Las pruebas E2E requieren el entorno QA.');
  }

  const client = new MongoClient(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(config.databaseName);
    return {
      users: db.collection('users'),
      commerceTypes: db.collection('commercetypes'),
      categories: db.collection('categories'),
      products: db.collection('products'),
      favorites: db.collection('favorites'),
      addresses: db.collection('addresses'),
      carts: db.collection('carts'),
      orders: db.collection('orders'),
      close: () => client.close(),
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
