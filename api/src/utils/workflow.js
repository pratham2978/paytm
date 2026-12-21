const ALLOWED_TRANSITIONS = Object.freeze({
  SUBMITTED: ['DOCUMENT_PENDING', 'SURVEY', 'CLOSED'],
  DOCUMENT_PENDING: ['SURVEY', 'VERIFICATION', 'HUMAN_REVIEW', 'CLOSED'],
  SURVEY: ['DOCUMENT_PENDING', 'VERIFICATION', 'HUMAN_REVIEW', 'CLOSED'],
  VERIFICATION: ['DOCUMENT_PENDING', 'SURVEY', 'HUMAN_REVIEW', 'UNDER_REVIEW', 'CLOSED'],
  HUMAN_REVIEW: ['DOCUMENT_PENDING', 'VERIFICATION', 'UNDER_REVIEW', 'CLOSED'],
  UNDER_REVIEW: ['DOCUMENT_PENDING', 'HUMAN_REVIEW', 'CLOSED'],
  CLOSED: [],
});

const HUMAN_ONLY_TARGET_STATUSES = new Set(['UNDER_REVIEW', 'CLOSED']);

function isValidTransition(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
}

function requiresHumanAuthority(toStatus) {
  return HUMAN_ONLY_TARGET_STATUSES.has(toStatus);
}

function getAllowedNextStatuses(fromStatus) {
  return [...(ALLOWED_TRANSITIONS[fromStatus] || [])];
}

module.exports = {
  ALLOWED_TRANSITIONS,
  HUMAN_ONLY_TARGET_STATUSES,
  isValidTransition,
  requiresHumanAuthority,
  getAllowedNextStatuses,
};
