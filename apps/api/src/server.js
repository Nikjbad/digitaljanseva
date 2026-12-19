import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './database/mongoose.js';
import { createApp } from './app.js';

let server;

async function start() {
  try {
    await connectDatabase();
  } catch (err) {
    console.error('[MongoDB] Initial connection error:', err.message);
    if (env.isProd) {
      console.error('[FATAL] Cannot start production server without MongoDB.');
      process.exit(1);
    }
    console.warn('[DEV] Check MONGODB_URI in .env to connect to MongoDB Atlas.');
  }

  const app = createApp();
  server = app.listen(env.port, () => {
    console.log(
      JSON.stringify({
        event: 'server_started',
        port: env.port,
        env: env.nodeEnv,
        apiUrl: `${env.apiUrl}${env.apiPrefix}`,
        docsUrl: `${env.apiUrl}${env.apiPrefix}/docs`,
      }),
    );
  });
}

async function shutdown(signal) {
  console.log(`[Shutdown] Received ${signal}. Closing server gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDatabase();
      console.log('[Shutdown] Clean exit complete.');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('[UnhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
  shutdown('uncaughtException');
});

start();
