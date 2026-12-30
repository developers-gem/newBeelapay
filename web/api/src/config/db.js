import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
import dns from "dns";

dns.setServers(["1.1.1.1", "8.8.8.8"])


mongoose.set('strictQuery', true);

export async function connectMongo() {
  mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));

  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
}

export async function disconnectMongo() {
  await mongoose.disconnect();
}

export function mongoReadyState() {
  // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
  return mongoose.connection.readyState;
}
