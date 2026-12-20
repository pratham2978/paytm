const VALID_ISSUES = ['BREAKDOWN', 'ACCIDENT', 'BATTERY_ISSUE', 'REPAIR', 'OTHER'];
const VALID_BOOKING_TYPES = ['RENTAL', 'REPAIR'];
const RECOVERY_STAGES = [
  'REPORTED',
  'PARTNER_SELECTED',
  'SERVICE_STARTED',
  'VEHICLE_READY',
  'BACK_TO_EARNING',
];

function createDowntimeCasePayload({
  riderId,
  vehicleType = 'TWO_WHEELER',
  issueType,
  description,
  latitude,
  longitude,
  needsTemporaryVehicle,
}) {
  if (!VALID_ISSUES.includes(issueType)) {
    throw new Error('Invalid vehicle issue');
  }
  if (!riderId || !vehicleType || !description) {
    throw new Error('Missing required information');
  }
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    throw new Error('Valid location is required');
  }
  return {
    riderId,
    vehicleType,
    issueType,
    description,
    location: { latitude, longitude },
    needsTemporaryVehicle: Boolean(needsTemporaryVehicle),
    status: 'REPORTED',
    createdAt: new Date().toISOString(),
  };
}

function calculateDistanceKm(origin, destination) {
  const toRadians = (degrees) => degrees * (Math.PI / 180);
  const earthRadiusKm = 6371;
  const latDiff = toRadians(destination.latitude - origin.latitude);
  const lonDiff = toRadians(destination.longitude - origin.longitude);
  const a =
    Math.sin(latDiff / 2) ** 2 +
    Math.cos(toRadians(origin.latitude)) *
      Math.cos(toRadians(destination.latitude)) *
      Math.sin(lonDiff / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

function rankPartners(partners) {
  if (!partners.length) return [];
  const maxPrice = Math.max(...partners.map((p) => Number(p.price_per_day || p.price || 0))) || 1;
  const maxDistance = Math.max(...partners.map((p) => Number(p.distanceKm || 0))) || 1;

  return partners
    .map((partner) => {
      const priceVal = Number(partner.price_per_day ?? partner.price ?? 0);
      const distVal = Number(partner.distanceKm ?? 0);
      const priceScore = 1 - priceVal / maxPrice;
      const distanceScore = 1 - distVal / maxDistance;
      const availabilityScore = Number(partner.available_units || 0) > 0 ? 1 : 0;
      const score = priceScore * 0.40 + distanceScore * 0.25 + availabilityScore * 0.35;
      return {
        ...partner,
        recommendationScore: Number(score.toFixed(3)),
      };
    })
    .sort((a, b) => b.recommendationScore - a.recommendationScore);
}

function updateRecoveryStatus(currentStatus, nextStatus) {
  const currentIndex = RECOVERY_STAGES.indexOf(currentStatus);
  const nextIndex = RECOVERY_STAGES.indexOf(nextStatus);
  if (currentIndex === -1 || nextIndex === -1) {
    throw new Error('Invalid recovery status');
  }
  if (nextIndex !== currentIndex + 1) {
    throw new Error('Invalid recovery transition');
  }
  return { status: nextStatus, updatedAt: new Date().toISOString() };
}

module.exports = {
  VALID_ISSUES,
  VALID_BOOKING_TYPES,
  RECOVERY_STAGES,
  createDowntimeCasePayload,
  calculateDistanceKm,
  rankPartners,
  updateRecoveryStatus,
};
