function normalizeRole(role) {
  return String(role || '').toUpperCase();
}

function canUserAccessClaim(user, claim) {
  if (!user || !claim) return false;
  const role = normalizeRole(user.role);
  if (role === 'ADMIN') return true;
  if (role === 'CUSTOMER') return claim.customer_id === user.id;
  if (role === 'AGENT') return claim.assigned_agent_id === user.id;
  return false;
}

function canUserReviewClaim(user, claim) {
  if (!user || !claim) return false;
  const role = normalizeRole(user.role);
  if (role === 'ADMIN') return true;
  if (role === 'AGENT') return claim.assigned_agent_id === user.id;
  return false;
}

function canUserAccessSession(user, session, claim = null) {
  if (!user || !session) return false;
  const role = normalizeRole(user.role);
  if (role === 'ADMIN') return true;
  if (session.customer_id === user.id) return true;
  if (role === 'AGENT' && claim && claim.assigned_agent_id === user.id) return true;
  return false;
}

module.exports = {
  normalizeRole,
  canUserAccessClaim,
  canUserReviewClaim,
  canUserAccessSession,
};
