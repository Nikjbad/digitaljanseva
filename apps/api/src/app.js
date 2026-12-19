import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './database/mongoose.js';
import { globalRateLimiter } from './middleware/auth.js';
import { errorHandler } from './utils/errors.js';
import { storageService } from './services/storage.service.js';
import { isAIConfigured } from './services/ai.service.js';
import { paymentService } from './services/payment.service.js';
import { emailService } from './services/email.service.js';

import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import documentRoutes from './routes/documents.routes.js';
import formRoutes from './routes/forms.routes.js';
import applicationRoutes from './routes/applications.routes.js';
import paymentRoutes from './routes/payments.routes.js';
import aiRoutes from './routes/ai.routes.js';
import operatorRoutes from './routes/operators.routes.js';
import adminRoutes from './routes/admin.routes.js';
import notificationRoutes from './routes/notifications.routes.js';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'DigitalJanSeva Production REST API',
    version: '2.1.0',
    description: "DigitalJanSeva — India's Unified Digital Citizen Service Platform API (160+ services, MongoDB + ImageKit + Gemini AI).",
  },
  servers: [{ url: env.apiPrefix }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
  paths: {
    '/health': { get: { summary: 'System health & dependency status' } },
    '/auth/register': { post: { summary: 'Register citizen or Jan Seva operator' } },
    '/auth/login': { post: { summary: 'Login and issue JWT access & rotated refresh tokens' } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token' } },
    '/auth/forgot-password': { post: { summary: 'Request 6-digit password reset OTP' } },
    '/auth/reset-password': { post: { summary: 'Verify OTP and reset password' } },
    '/profile': { get: { summary: 'Get citizen profile' }, put: { summary: 'Update citizen profile' } },
    '/profile/export': { get: { summary: 'DPDP JSON personal data export' } },
    '/profile/account': { delete: { summary: 'Permanent DPDP account & document deletion' } },
    '/forms': { get: { summary: 'Search and filter published government services' } },
    '/forms/{idOrSlug}': { get: { summary: 'Get service form details & active version schema' } },
    '/documents/upload': { post: { summary: 'Upload private doc to ImageKit or AES-256 local vault' } },
    '/documents/{id}/signed-url': { get: { summary: 'Issue short-lived signed download URL' } },
    '/applications': { get: { summary: 'List user applications' }, post: { summary: 'Start draft with profile auto-fill' } },
    '/applications/{id}/generate-pdf': { post: { summary: 'Generate print-ready A4 PDF via pdf-lib' } },
    '/payments/create-order': { post: { summary: 'Create idempotent payment order' } },
    '/ai/chat': { post: { summary: 'RAG-grounded JanSathi AI chat (Gemini / Groq)' } },
    '/operators/dashboard': { get: { summary: 'Operator panel metrics & status' } },
    '/admin/metrics': { get: { summary: 'Admin platform overview & system health' } },
  },
};

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(compression());

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (env.corsOrigins.includes(origin) || env.isDev) return cb(null, true);
        return cb(new Error('CORS blocked'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  // Strip MongoDB operators ($gt, $where, etc.) from user input to prevent NoSQL injection
  app.use(mongoSanitize({ replaceWith: '_' }));

  // Request ID & structured request logging
  app.use((req, res, next) => {
    const start = Date.now();
    req.requestId = String(req.headers['x-request-id'] || crypto.randomUUID());
    res.setHeader('X-Request-Id', req.requestId);
    res.on('finish', () => {
      if (!env.isTest && req.originalUrl !== `${env.apiPrefix}/health`) {
        console.log(
          JSON.stringify({
            level: res.statusCode >= 500 ? 'error' : 'info',
            reqId: req.requestId,
            method: req.method,
            path: req.originalUrl,
            status: res.statusCode,
            ms: Date.now() - start,
          }),
        );
      }
    });
    next();
  });

  app.use(globalRateLimiter);

  const p = env.apiPrefix;

  app.get(`${p}/health`, async (_req, res) => {
    const db = await checkDatabaseHealth();
    res.status(db.ok ? 200 : 503).json({
      success: db.ok,
      service: 'digitaljanseva-api',
      version: '2.1.0',
      env: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies: {
        database: db,
        storage: { driver: storageService.activeDriver },
        ai: { configured: isAIConfigured(), provider: env.aiProvider, model: env.aiModel || null },
        email: { configured: emailService.isConfigured, driver: env.emailDriver },
        payments: { driver: paymentService.activeDriver },
      },
    });
  });

  app.use(`${p}/docs`, swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get(`${p}/openapi.json`, (_req, res) => res.json(openApiSpec));

  app.use(`${p}/auth`, authRoutes);
  app.use(`${p}/profile`, profileRoutes);
  app.use(`${p}/documents`, documentRoutes);
  app.use(`${p}/forms`, formRoutes);
  app.use(`${p}/applications`, applicationRoutes);
  app.use(`${p}/payments`, paymentRoutes);
  app.use(`${p}/ai`, aiRoutes);
  app.use(`${p}/operators`, operatorRoutes);
  app.use(`${p}/admin`, adminRoutes);
  app.use(`${p}/notifications`, notificationRoutes);
  app.use(`${p}/analytics`, notificationRoutes);

  app.use((req, res) =>
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: `Route not found: ${req.method} ${req.originalUrl}` },
    }),
  );

  app.use(errorHandler);
  return app;
}
