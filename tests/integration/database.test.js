import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, test } from 'vitest';

import { loadEnvironment } from '../../src/config/environment.js';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from '../../src/infrastructure/database/mongoose.js';
import {
  createSessionMiddleware,
  createSessionStore,
} from '../../src/infrastructure/session/session.js';

const config = loadEnvironment();

/** @type {import('mongoose').Connection} */
let connection;

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  connection = await connectDatabase(config);
}, 15_000);

afterAll(async () => {
  await disconnectDatabase();
});

test('conecta a la base QA y comprueba disponibilidad real', async () => {
  assert.equal(connection.name, 'appcenar_qa');
  assert.equal(await isDatabaseReady(connection), true);
});

test('el replica set permite confirmar y revertir transacciones', async () => {
  const db = connection.db;
  assert.ok(db);

  const collection = await db.createCollection('integration_' + randomUUID().replaceAll('-', ''));
  const session = await connection.startSession();

  try {
    await session.withTransaction(async () => {
      await collection.insertMany([{ value: 'one' }, { value: 'two' }], { session });
    });
    assert.equal(await collection.countDocuments(), 2);

    await assert.rejects(
      session.withTransaction(async () => {
        await collection.insertOne({ value: 'rollback' }, { session });
        throw new Error('rollback');
      }),
      /rollback/,
    );

    assert.equal(await collection.countDocuments(), 2);
  } finally {
    await session.endSession();
    await collection.drop();
  }
});

test('persiste sesiones reales entre solicitudes HTTP y permite destruirlas', async () => {
  const app = express();
  const store = createSessionStore(connection);
  const marker = randomUUID();

  app.use(createSessionMiddleware(config, store));
  app.post('/session', (req, res) => {
    Object.assign(req.session, { marker });
    res.sendStatus(204);
  });
  app.get('/session', (req, res) => {
    res.json({ marker: Reflect.get(req.session, 'marker') ?? null });
  });
  app.delete('/session', (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.sendStatus(204);
    });
  });

  const agent = request.agent(app);
  try {
    const response = await agent.post('/session').expect(204);
    assert.match(String(response.headers['set-cookie']), /HttpOnly/);
    assert.match(String(response.headers['set-cookie']), /SameSite=Lax/);
    await agent.get('/session').expect(200, { marker });
    const db = connection.db;
    assert.ok(db);
    const stored = await db.collection('sessions').findOne({ session: { $regex: marker } });
    assert.ok(stored, 'La sesión debe existir en MongoDB');
  } finally {
    await agent.delete('/session').expect(204);
  }
  await agent.get('/session').expect(200, { marker: null });
});
