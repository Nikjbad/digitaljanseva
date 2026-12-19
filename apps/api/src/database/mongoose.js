import mongoose from 'mongoose';
import { env } from '../config/env.js';

let isConnected = false;

export async function connectDatabase() {
  if (isConnected) return mongoose.connection;
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
  });
  isConnected = true;
  console.log('[MongoDB] Connected successfully');
  return mongoose.connection;
}

export async function checkDatabaseHealth() {
  const start = Date.now();
  try {
    if (mongoose.connection.readyState !== 1) {
      return { ok: false, latencyMs: 0, error: 'MongoDB not connected' };
    }
    await mongoose.connection.db.admin().ping();
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Ping failed',
    };
  }
}

export async function disconnectDatabase() {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
}
