const { Server } = require('socket.io');
const env = require('../config/env');
const db = require('../config/db');
const { verifyAccessToken } = require('../middleware/auth');
const { canUserAccessClaim, normalizeRole } = require('../utils/access');

let ioInstance = null;

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.WEB_ORIGIN,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Authenticate every socket handshake via JWT
  ioInstance.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth && socket.handshake.auth.token) ||
        (typeof socket.handshake.headers.authorization === 'string' &&
          socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '').trim());
      if (!token) {
        return next(new Error('Authentication token required.'));
      }
      const decoded = verifyAccessToken(token);
      socket.user = {
        id: decoded.sub,
        email: decoded.email,
        role: normalizeRole(decoded.role),
      };
      return next();
    } catch (err) {
      return next(new Error('Invalid or expired authentication token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.on('claim:join', async (claimId, ack) => {
      try {
        if (!claimId || typeof claimId !== 'string') {
          if (typeof ack === 'function') ack({ ok: false, error: 'claimId is required' });
          return;
        }
        const res = await db.query(
          'SELECT id, customer_id, assigned_agent_id FROM public.claims WHERE id = $1',
          [claimId]
        );
        const claim = res.rows[0];
        if (!claim || !canUserAccessClaim(socket.user, claim)) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Not authorized to join this claim room' });
          return;
        }
        await socket.join(`claim:${claimId}`);
        if (typeof ack === 'function') ack({ ok: true, room: `claim:${claimId}` });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Failed to join claim room' });
      }
    });

    socket.on('claim:leave', (claimId) => {
      if (claimId && typeof claimId === 'string') {
        socket.leave(`claim:${claimId}`);
      }
    });
  });

  return ioInstance;
}

function getIo() {
  return ioInstance;
}

function emitClaimEvent(claimId, eventName, payload) {
  if (!ioInstance || !claimId) return;
  // Never emit sensitive document bytes or credentials over socket events
  ioInstance.to(`claim:${claimId}`).emit(eventName, payload);
}

module.exports = {
  initSocket,
  getIo,
  emitClaimEvent,
};
