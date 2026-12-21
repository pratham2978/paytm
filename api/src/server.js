const http = require('http');
const env = require('./config/env');
const { createApp } = require('./app');
const { initSocket } = require('./services/socketService');
const { closePool } = require('./config/db');

const app = createApp();
const server = http.createServer(app);

initSocket(server);

server.listen(env.PORT, () => {
  console.log(`[paytm-saathi-api] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal) {
  console.log(`[paytm-saathi-api] received ${signal}, shutting down...`);
  server.close(async () => {
    await closePool().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
