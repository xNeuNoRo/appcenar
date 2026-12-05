import mongoose from 'mongoose';

/**
 * Establece la conexión antes de aceptar peticiones. Los modelos utilizan
 * la conexión por defecto de Mongoose y no encolan operaciones sin conexión.
 *
 * @param {import('../../config/environment.js').AppConfig} config
 */
export async function connectDatabase(config) {
  mongoose.set('bufferCommands', false);

  await mongoose.connect(config.mongodbUri, {
    dbName: config.databaseName,
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

/**
 * Comprueba la disponibilidad real de MongoDB, no solo el estado del socket.
 *
 * @param {import('mongoose').Connection} connection
 */
export async function isDatabaseReady(connection) {
  if (connection.readyState !== 1 || !connection.db) {
    return false;
  }

  try {
    await connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
    return true;
  } catch {
    return false;
  }
}
