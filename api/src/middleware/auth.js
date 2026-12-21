const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AppError } = require('./errorHandler');
const { normalizeRole } = require('../utils/access');

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: normalizeRole(user.role),
      full_name: user.full_name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1].trim() || null;
}

function authenticate(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }
  try {
    const decoded = verifyAccessToken(token);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: normalizeRole(decoded.role),
      full_name: decoded.full_name || '',
    };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token has expired.' : 'Invalid authentication token.';
    return next(new AppError(message, 401, 'UNAUTHORIZED'));
  }
}

function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map(normalizeRole);
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!normalizedAllowed.includes(normalizeRole(req.user.role))) {
      return next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

function requireInternalKey(req, res, next) {
  const provided = req.headers['x-internal-api-key'];
  if (!provided || typeof provided !== 'string') {
    return next(new AppError('Internal API key required.', 401, 'UNAUTHORIZED'));
  }
  const expectedBuf = Buffer.from(env.INTERNAL_API_KEY, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return next(new AppError('Invalid internal API key.', 401, 'UNAUTHORIZED'));
  }
  return next();
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  authenticate,
  requireRole,
  requireInternalKey,
};
