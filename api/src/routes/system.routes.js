const express = require('express');

function createSystemRouter(db) {
  const router = express.Router();

  router.get('/health/live', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'paytm-saathi-api',
      check: 'liveness',
    });
  });

  router.get('/health/ready', async (req, res) => {
    try {
      await db.query('SELECT 1');

      res.status(200).json({
        status: 'ready',
        service: 'paytm-saathi-api',
        checks: {
          database: 'connected',
        },
      });
    } catch (error) {
      console.error('[READINESS CHECK FAILED]', error.message);

      res.status(503).json({
        status: 'not_ready',
        service: 'paytm-saathi-api',
        checks: {
          database: 'unavailable',
        },
      });
    }
  });

  return router;
}

module.exports = createSystemRouter;
