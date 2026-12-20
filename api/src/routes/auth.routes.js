const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate, signAccessToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/security.middleware');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { recordAuditLog } = require('../utils/audit');
const { normalizeRole } = require('../utils/access');

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, 'Password is required'),
});

router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await db.query(
      `SELECT id, email, full_name, phone, password_hash, role, preferred_language, is_active
         FROM public.app_users
        WHERE lower(email) = $1
        LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    if (!user || !user.is_active || !user.password_hash) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signAccessToken(user);

    await recordAuditLog({
      action: 'USER_LOGIN',
      entityType: 'app_users',
      entityId: user.id,
      actorId: user.id,
      actorRole: normalizeRole(user.role),
      payload: { email: user.email },
    }).catch(() => {});

    return sendSuccess(res, {
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        phone: user.phone,
        role: normalizeRole(user.role),
        preferred_language: user.preferred_language,
      },
    });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT id, email, full_name, phone, role, preferred_language, is_active, created_at
         FROM public.app_users
        WHERE id = $1
        LIMIT 1`,
      [req.user.id]
    );
    const user = result.rows[0];
    if (!user || !user.is_active) {
      throw new AppError('User account not found or inactive.', 401, 'UNAUTHORIZED');
    }
    return sendSuccess(res, {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      phone: user.phone,
      role: normalizeRole(user.role),
      preferred_language: user.preferred_language,
      created_at: user.created_at,
    });
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await recordAuditLog({
      action: 'USER_LOGOUT',
      entityType: 'app_users',
      entityId: req.user.id,
      actorId: req.user.id,
      actorRole: req.user.role,
    }).catch(() => {});

    return sendSuccess(res, { message: 'Logged out successfully. Discard your client token.' });
  })
);

module.exports = router;
