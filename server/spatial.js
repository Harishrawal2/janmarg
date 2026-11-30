const crypto = require('crypto');

const EARTH_RADIUS_METERS = 6371000;

const WARDS = [
  // Kanpur Municipal Wards
  { id: 'KNP-W01', city: 'Kanpur', name: 'Swaroop Nagar', lat: 26.4812, lng: 80.3145, engineer: 'R. K. Verma', sensitiveZone: 'Hospital Corridor', zoneMultiplier: 1.35 },
  { id: 'KNP-W02', city: 'Kanpur', name: 'Civil Lines', lat: 26.4699, lng: 80.3490, engineer: 'A. Tiwari', sensitiveZone: 'Admin & Transit Hub', zoneMultiplier: 1.25 },
  { id: 'KNP-W03', city: 'Kanpur', name: 'Kakadeo', lat: 26.4765, lng: 80.2921, engineer: 'S. Mishra', sensitiveZone: 'Education Cluster', zoneMultiplier: 1.30 },
  { id: 'KNP-W04', city: 'Kanpur', name: 'Kidwai Nagar', lat: 26.4321, lng: 80.3267, engineer: 'P. Gupta', sensitiveZone: 'Residential Dense', zoneMultiplier: 1.15 },
  // Lucknow Municipal Wards
  { id: 'LKO-W01', city: 'Lucknow', name: 'Hazratganj', lat: 26.8467, lng: 80.9462, engineer: 'V. Singh', sensitiveZone: 'Commercial & Metro', zoneMultiplier: 1.30 },
  { id: 'LKO-W02', city: 'Lucknow', name: 'Gomti Nagar', lat: 26.8505, lng: 81.0020, engineer: 'N. Srivastava', sensitiveZone: 'Hospital & IT Zone', zoneMultiplier: 1.25 },
  { id: 'LKO-W03', city: 'Lucknow', name: 'Alambagh', lat: 26.8142, lng: 80.8975, engineer: 'D. Yadav', sensitiveZone: 'Bus & Rail Terminal', zoneMultiplier: 1.35 },
  // Varanasi Municipal Wards
  { id: 'VNS-W01', city: 'Varanasi', name: 'Dashashwamedh', lat: 25.3069, lng: 83.0104, engineer: 'M. Pandey', sensitiveZone: 'Heritage & Ghat', zoneMultiplier: 1.40 },
  { id: 'VNS-W02', city: 'Varanasi', name: 'Lanka', lat: 25.2797, lng: 82.9998, engineer: 'K. Chaubey', sensitiveZone: 'University & Hospital', zoneMultiplier: 1.35 },
  { id: 'VNS-W03', city: 'Varanasi', name: 'Sigra', lat: 25.3176, lng: 82.9873, engineer: 'R. Dubey', sensitiveZone: 'Commercial Arterial', zoneMultiplier: 1.20 }
];

const CATEGORY_SLA_HOURS = {
  water_main_break: 6,
  drainage_overflow: 12,
  road_pothole: 48,
  streetlight_outage: 24,
  solid_waste: 12,
  electrical_hazard: 4
};

const CATEGORY_BASE_SEVERITY = {
  electrical_hazard: 95,
  water_main_break: 85,
  drainage_overflow: 75,
  streetlight_outage: 60,
  solid_waste: 55,
  road_pothole: 50
};

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

function matchNearestWard(lat, lng, cityFilter = null) {
  const candidates = cityFilter
    ? WARDS.filter((w) => w.city.toLowerCase() === cityFilter.toLowerCase())
    : WARDS;
  let best = candidates[0];
  let bestDist = Infinity;

  for (const ward of candidates) {
    const dist = haversineMeters(lat, lng, ward.lat, ward.lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = ward;
    }
  }
  return { ward: best, distanceMeters: Math.round(bestDist) };
}

function findDuplicateCluster(existingTickets, { lat, lng, category, radiusMeters = 250 }) {
  for (const ticket of existingTickets) {
    if (ticket.status === 'RESOLVED') continue;
    if (ticket.category !== category) continue;
    const dist = haversineMeters(lat, lng, ticket.lat, ticket.lng);
    if (dist <= radiusMeters) {
      return { parentTicket: ticket, distanceMeters: Math.round(dist) };
    }
  }
  return null;
}

function computePriorityScore({ category, ward, reportCount = 1 }) {
  const base = CATEGORY_BASE_SEVERITY[category] || 50;
  const clusterBoost = Math.min((reportCount - 1) * 6, 24);
  const raw = Math.round(base * ward.zoneMultiplier + clusterBoost);
  return Math.min(raw, 100);
}

function computeEvidenceHash(payload) {
  const canonical = JSON.stringify({
    title: payload.title,
    category: payload.category,
    lat: Number(payload.lat).toFixed(5),
    lng: Number(payload.lng).toFixed(5),
    createdAt: payload.createdAt
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

module.exports = {
  WARDS,
  CATEGORY_SLA_HOURS,
  haversineMeters,
  matchNearestWard,
  findDuplicateCluster,
  computePriorityScore,
  computeEvidenceHash
};
