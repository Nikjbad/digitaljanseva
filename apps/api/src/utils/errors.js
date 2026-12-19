export class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
  static badRequest(message, details, code = 'BAD_REQUEST') {
    return new AppError(400, code, message, details);
  }
  static unauthorized(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'You do not have permission to perform this action') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Resource not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }
  static conflict(message) {
    return new AppError(409, 'CONFLICT', message);
  }
}

export function sendSuccess(res, data, options = {}) {
  const payload = {
    success: true,
    ...(options.message ? { message: options.message } : {}),
    data,
    ...(options.meta ? { meta: options.meta } : {}),
  };
  return res.status(options.statusCode || 200).json(payload);
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(AppError.badRequest(details[0]?.message || 'Validation failed', details, 'VALIDATION_ERROR'));
    }
    req.body = result.data;
    next();
  };
}

export function isValidObjectId(id) {
  return /^[a-f\d]{24}$/i.test(String(id || ''));
}

export function assertObjectId(id, label = 'Resource ID') {
  if (!isValidObjectId(id)) {
    throw AppError.badRequest(`Invalid ${label}`);
  }
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_ID', message: 'Invalid identifier format.' },
    });
  }
  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE_KEY', message: 'A record with this value already exists.' },
    });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      error: { code: 'FILE_TOO_LARGE', message: 'Uploaded file exceeds maximum allowed size (5 MB).' },
    });
  }
  if (err?.message === 'CORS blocked') {
    return res.status(403).json({
      success: false,
      error: { code: 'CORS_BLOCKED', message: 'Origin is not permitted by CORS policy.' },
    });
  }
  console.error(JSON.stringify({ level: 'error', reqId: req?.requestId, path: req?.originalUrl, message: err?.message }));
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: process.env.NODE_ENV === 'production' ? 'Something went wrong. Please try again.' : err?.message || 'Internal server error' },
  });
}
