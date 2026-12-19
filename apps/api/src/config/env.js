import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isDev: nodeEnv === 'development',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 4000),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  appName: process.env.APP_NAME || 'DigitalJanSeva',
  appUrl: (process.env.APP_URL || (nodeEnv === 'production' ? 'https://digitaljanseva-web.onrender.com' : 'http://localhost:5173')).replace(/\/+$/, ''),
  apiUrl: (process.env.API_URL || (nodeEnv === 'production' ? 'https://digitaljanseva-api.onrender.com' : 'http://localhost:4000')).replace(/\/+$/, ''),
  corsOrigins: Array.from(
    new Set([
      ...(process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
        .split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean),
      ...(nodeEnv === 'production' ? ['https://digitaljanseva-web.onrender.com'] : []),
    ]),
  ),

  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jansathi',

  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-in-production-32bytes',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-in-production-32bytes',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  otpExpiresMinutes: Number(process.env.OTP_EXPIRES_MINUTES || 10),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production',

  documentEncryptionKey:
    process.env.DOCUMENT_ENCRYPTION_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',

  storageDriver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
  localStoragePath: process.env.LOCAL_STORAGE_PATH || './storage/private',
  imagekitPublicKey: process.env.IMAGEKIT_PUBLIC_KEY || '',
  imagekitPrivateKey: process.env.IMAGEKIT_PRIVATE_KEY || '',
  imagekitUrlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT || '',
  imagekitFolder: process.env.IMAGEKIT_FOLDER || '/jansathi-private',
  signedUrlExpiresSeconds: Number(process.env.SIGNED_URL_EXPIRES_SECONDS || 300),
  maxUploadFileSizeMb: Number(process.env.MAX_UPLOAD_FILE_SIZE_MB || 5),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_FILE_SIZE_MB || 5) * 1024 * 1024,

  aiProvider: process.env.AI_PROVIDER || 'unconfigured',
  aiBaseUrl: process.env.AI_BASE_URL || '',
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || '',
  aiMaxTokens: Number(process.env.AI_MAX_TOKENS || 1024),
  aiTemperature: Number(process.env.AI_TEMPERATURE || 0.2),
  aiRateLimitPerHour: Number(process.env.AI_RATE_LIMIT_PER_HOUR || 30),

  emailDriver: (process.env.EMAIL_DRIVER || 'dev_console').toLowerCase(),
  brevoApiKey: process.env.BREVO_API_KEY || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'DigitalJanSeva Support <ng318833@gmail.com>',
  adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL || 'ng318833@gmail.com',
  supportPhone: process.env.SUPPORT_PHONE || '7505640600',
  supportEmail: process.env.SUPPORT_EMAIL || 'ng318833@gmail.com',

  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',

  // Free forever Telegram Bot API (for instant Admin & user alerts)
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramAdminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID || '',

  // Optional SMS API (Fast2SMS / MSG91 / 2Factor / generic GET/POST)
  smsApiKey: process.env.SMS_API_KEY || '',
  smsSenderId: process.env.SMS_SENDER_ID || '',

  paymentDriver: (process.env.PAYMENT_DRIVER || 'free_sandbox').toLowerCase(),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  currency: process.env.CURRENCY || 'INR',
  defaultTaxRatePercent: Number(process.env.DEFAULT_TAX_RATE_PERCENT || 18),

  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 300),
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 25),
};

// Fail fast in production if insecure default secrets are left configured
if (env.isProd) {
  const problems = [];
  if (env.jwtAccessSecret.includes('dev-only') || env.jwtAccessSecret.includes('replace-with') || env.jwtAccessSecret.length < 32) {
    problems.push('JWT_ACCESS_SECRET must be a strong random secret (>= 32 chars)');
  }
  if (env.jwtRefreshSecret.includes('dev-only') || env.jwtRefreshSecret.includes('replace-with') || env.jwtRefreshSecret.length < 32) {
    problems.push('JWT_REFRESH_SECRET must be a strong random secret (>= 32 chars)');
  }
  if (env.documentEncryptionKey.startsWith('0123456789abcdef') || env.documentEncryptionKey.length !== 64) {
    problems.push('DOCUMENT_ENCRYPTION_KEY must be a unique 64-character hex string');
  }
  if (env.mongodbUri.includes('127.0.0.1') || env.mongodbUri.includes('localhost')) {
    console.warn('[WARN] MONGODB_URI points to localhost in production mode.');
  }
  if (problems.length > 0) {
    console.error('[FATAL] Production security check failed:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}
