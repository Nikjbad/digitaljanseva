import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AuditLog, Operator, User } from '../database/models.js';
import { AppError } from '../utils/errors.js';

function extractToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies?.accessToken) return String(req.cookies.accessToken);
  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) throw AppError.unauthorized('Missing authentication token');
    const decoded = jwt.verify(token, env.jwtAccessSecret);
    if (decoded.type !== 'access' || !decoded.sub) throw AppError.unauthorized('Invalid access token');

    const user = await User.findOne({ _id: decoded.sub, deletedAt: null }).lean();
    if (!user || user.status !== 'ACTIVE') throw AppError.unauthorized('Account unavailable or suspended');

    const operator = user.roles.includes('OPERATOR')
      ? await Operator.findOne({ userId: user._id }).lean()
      : null;

    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      roles: user.roles,
      operatorId: operator?._id?.toString() || null,
      operatorStatus: operator?.status || null,
    };
    next();
  } catch (err) {
    next(err instanceof AppError ? err : AppError.unauthorized('Invalid or expired access token'));
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const decoded = jwt.verify(token, env.jwtAccessSecret);
    if (decoded.type !== 'access' || !decoded.sub) return next();
    const user = await User.findOne({ _id: decoded.sub, deletedAt: null, status: 'ACTIVE' }).lean();
    if (user) {
      req.user = {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        roles: user.roles,
      };
    }
  } catch {
    // ignore optional token error
  }
  next();
}

export function requireRoles(...allowed) {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!req.user.roles.some((r) => allowed.includes(r))) {
      return next(AppError.forbidden(`Requires role: ${allowed.join(' or ')}`));
    }
    next();
  };
}

export function requireApprovedOperator(req, _res, next) {
  if (!req.user) return next(AppError.unauthorized());
  if (req.user.roles.includes('ADMIN') || req.user.roles.includes('SUPER_ADMIN')) return next();
  if (!req.user.operatorId || req.user.operatorStatus !== 'APPROVED') {
    return next(AppError.forbidden('Your Jan Seva Kendra operator account is pending admin approval'));
  }
  next();
}

export const globalRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' } },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'AUTH_RATE_LIMITED', message: 'Too many login attempts. Wait 15 minutes.' } },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: env.aiRateLimitPerHour,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'AI_RATE_LIMITED', message: 'Hourly AI query limit reached.' } },
});

export async function recordAuditLog({ actorId, actorEmail, action, resourceType, resourceId, req, metadata }) {
  try {
    await AuditLog.create({
      actorId: actorId || req?.user?.id || null,
      actorEmail: actorEmail || req?.user?.email || 'system',
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      ipAddress: req?.ip || null,
      metadata: metadata || {},
    });
  } catch {
    // Non-blocking audit log
  }
}
