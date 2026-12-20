function safeRate(numerator, denominator) {
  if (!denominator || denominator <= 0) return null;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function calculateNetworkMetrics({
  validRequests = 0,
  acceptedBookings = 0,
  eligibleCases = 0,
  returnedCases = 0,
  totalRecoveryHours = 0,
  completedRecoveryCases = 0,
  submittedRecords = 0,
  verifiedRecords = 0,
}) {
  return {
    partner_fulfilment_rate_pct: safeRate(acceptedBookings, validRequests),
    recovery_rate_pct: safeRate(returnedCases, eligibleCases),
    avg_recovery_hours:
      completedRecoveryCases > 0 ? Number((totalRecoveryHours / completedRecoveryCases).toFixed(2)) : null,
    verification_success_pct: safeRate(verifiedRecords, submittedRecords),
  };
}

function calculateContributionMargin({ revenuePerBooking, variableCostsPerBooking }) {
  const rev = Number(revenuePerBooking || 0);
  const cost = Number(variableCostsPerBooking || 0);
  return Number((rev - cost).toFixed(2));
}

function evaluatePartnerScorecard({ accepted = 0, totalRequests = 0, cancellations = 0, complaints = 0 }) {
  const fulfilmentRate = totalRequests > 0 ? Number(((accepted / totalRequests) * 100).toFixed(2)) : 100;
  const cancellationRate = totalRequests > 0 ? Number(((cancellations / totalRequests) * 100).toFixed(2)) : 0;
  const suspensionAlert = (totalRequests >= 3 && fulfilmentRate < 50) || complaints >= 3 || cancellationRate > 40;
  return {
    fulfilmentRate,
    cancellationRate,
    complaints,
    status: suspensionAlert ? 'SUSPENSION_ALERT' : 'HEALTHY',
  };
}

module.exports = {
  calculateNetworkMetrics,
  calculateContributionMargin,
  evaluatePartnerScorecard,
};
