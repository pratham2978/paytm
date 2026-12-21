const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const env = require('./config/env');
const db = require('./config/db');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { securityHeaders, apiLimiter } = require('./middleware/security.middleware');
const createSystemRouter = require('./routes/system.routes');

const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const claimsRoutes = require('./routes/claims.routes');
const documentsRoutes = require('./routes/documents.routes');
const chatRoutes = require('./routes/chat.routes');
const voiceRoutes = require('./routes/voice.routes');
const opsRoutes = require('./routes/ops.routes');
const auditRoutes = require('./routes/audit.routes');
const internalRoutes = require('./routes/internal.routes');
const kamaiRoutes = require('./routes/kamai.routes');
const protectionRoutes = require('./routes/protection.routes');
const continuityRoutes = require('./routes/continuity.routes');
const pilotRoutes = require('./routes/pilot.routes');
const scaleRoutes = require('./routes/scale.routes');
const kamaiAiRoutes = require('./routes/kamaiAi.routes');
const securityLabRoutes = require('./routes/securityLab.routes');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  // Security headers
  app.use(securityHeaders);

  // Restricted CORS
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-internal-api-key'],
    })
  );

  // Request logging (disabled in test mode to keep output clean)
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Request body size limits
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Rate limiting
  app.use('/api', apiLimiter);

  // Root health check (verifies PostgreSQL connectivity when DATABASE_URL is configured)
  app.get('/health', async (req, res) => {
    if (!env.DATABASE_URL) {
      return res.json({
        success: true,
        service: 'Paytm Saathi Claims API',
        database: 'not_configured',
        status: 'healthy',
      });
    }
    try {
      await db.query('SELECT 1');
      return res.json({
        success: true,
        service: 'Paytm Saathi Claims API',
        database: 'connected',
        status: 'healthy',
      });
    } catch {
      return res.status(503).json({
        success: false,
        service: 'Paytm Saathi Claims API',
        database: 'disconnected',
        status: 'unhealthy',
      });
    }
  });

  // API v1 routes
  app.use('/api/v1', createSystemRouter(db));
  app.use('/api/v1/health', healthRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/claims', claimsRoutes);
  app.use('/api/v1', documentsRoutes);
  app.use('/api/v1/chat', chatRoutes);
  app.use('/api/v1/voice', voiceRoutes);
  app.use('/api/v1/ops', opsRoutes);
  app.use('/api/v1/audit', auditRoutes);
  app.use('/api/v1/internal', internalRoutes);
  app.use('/api/v1', kamaiRoutes);
  app.use('/api/v1', protectionRoutes);
  app.use('/api/v1', continuityRoutes);
  app.use('/api/v1', pilotRoutes);
  app.use('/api/v1', scaleRoutes);
  app.use('/api/v1', kamaiAiRoutes);
  app.use('/api/v1', securityLabRoutes);

  // 404 & centralized error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
