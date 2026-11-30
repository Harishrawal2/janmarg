const fs = require('fs');
const path = require('path');
const {
  WARDS,
  CATEGORY_SLA_HOURS,
  matchNearestWard,
  findDuplicateCluster,
  computePriorityScore,
  computeEvidenceHash
} = require('./spatial');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'tickets.json');

function buildSeedTickets() {
  const now = Date.now();
  const seeds = [
    {
      id: 'JM-2026-101',
      title: 'Substation feeder line sparking near Swaroop Nagar crossing',
      category: 'electrical_hazard',
      city: 'Kanpur',
      lat: 26.4820,
      lng: 80.3152,
      reporter: 'Citizen #4412',
      status: 'DISPATCHED',
      reportCount: 3,
      createdAt: new Date(now - 2 * 3600 * 1000).toISOString()
    },
    {
      id: 'JM-2026-102',
      title: 'Stormwater drain choked outside Kakadeo coaching lane',
      category: 'drainage_overflow',
      city: 'Kanpur',
      lat: 26.4771,
      lng: 80.2930,
      reporter: 'Citizen #4419',
      status: 'IN_PROGRESS',
      reportCount: 4,
      createdAt: new Date(now - 5 * 3600 * 1000).toISOString()
    },
    {
      id: 'JM-2026-103',
      title: 'Main water supply pipe leak near Hazratganj metro gate 2',
      category: 'water_main_break',
      city: 'Lucknow',
      lat: 26.8473,
      lng: 80.9469,
      reporter: 'Citizen #4431',
      status: 'OPEN',
      reportCount: 2,
      createdAt: new Date(now - 4.5 * 3600 * 1000).toISOString()
    },
    {
      id: 'JM-2026-104',
      title: 'Streetlight circuit outage along Dashashwamedh approach road',
      category: 'streetlight_outage',
      city: 'Varanasi',
      lat: 25.3075,
      lng: 83.0110,
      reporter: 'Citizen #4440',
      status: 'OPEN',
      reportCount: 1,
      createdAt: new Date(now - 9 * 3600 * 1000).toISOString()
    },
    {
      id: 'JM-2026-105',
      title: 'Deep arterial pothole causing bus bottleneck at Alambagh',
      category: 'road_pothole',
      city: 'Lucknow',
      lat: 26.8148,
      lng: 80.8981,
      reporter: 'Citizen #4452',
      status: 'RESOLVED',
      reportCount: 2,
      createdAt: new Date(now - 30 * 3600 * 1000).toISOString(),
      resolvedAt: new Date(now - 12 * 3600 * 1000).toISOString()
    }
  ];

  return seeds.map((item) => {
    const { ward, distanceMeters } = matchNearestWard(item.lat, item.lng, item.city);
    const slaHours = CATEGORY_SLA_HOURS[item.category] || 24;
    const slaDeadline = new Date(new Date(item.createdAt).getTime() + slaHours * 3600 * 1000).toISOString();
    return {
      ...item,
      wardId: ward.id,
      wardName: ward.name,
      assignedEngineer: ward.engineer,
      sensitiveZone: ward.sensitiveZone,
      wardDistanceMeters: distanceMeters,
      priorityScore: computePriorityScore({ category: item.category, ward, reportCount: item.reportCount }),
      slaHours,
      slaDeadline,
      evidenceHash: computeEvidenceHash(item),
      auditLog: [
        { ts: item.createdAt, action: 'CREATED', detail: `Auto-routed to ${ward.id} (${ward.name})` }
      ]
    };
  });
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial = buildSeedTickets();
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readTickets() {
  ensureStore();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(raw);
}

function writeTickets(tickets) {
  ensureStore();
  fs.writeFileSync(DATA_FILE, JSON.stringify(tickets, null, 2), 'utf8');
}

function createOrClusterTicket({ title, category, city, lat, lng, reporter = 'Citizen Portal' }) {
  const tickets = readTickets();
  const duplicate = findDuplicateCluster(tickets, { lat, lng, category, radiusMeters: 250 });

  if (duplicate) {
    const target = tickets.find((t) => t.id === duplicate.parentTicket.id);
    const ward = WARDS.find((w) => w.id === target.wardId) || WARDS[0];
    target.reportCount += 1;
    target.priorityScore = computePriorityScore({
      category: target.category,
      ward,
      reportCount: target.reportCount
    });
    target.auditLog.push({
      ts: new Date().toISOString(),
      action: 'CLUSTERED_DUPLICATE',
      detail: `Merged nearby report (${duplicate.distanceMeters}m away) from ${reporter}`
    });
    writeTickets(tickets);
    return { clustered: true, distanceMeters: duplicate.distanceMeters, ticket: target };
  }

  const createdAt = new Date().toISOString();
  const { ward, distanceMeters } = matchNearestWard(lat, lng, city || null);
  const slaHours = CATEGORY_SLA_HOURS[category] || 24;
  const slaDeadline = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();
  const nextNum = 101 + tickets.length;

  const newTicket = {
    id: `JM-2026-${nextNum}`,
    title: title.trim(),
    category,
    city: ward.city,
    lat: Number(lat),
    lng: Number(lng),
    reporter,
    status: 'OPEN',
    reportCount: 1,
    createdAt,
    wardId: ward.id,
    wardName: ward.name,
    assignedEngineer: ward.engineer,
    sensitiveZone: ward.sensitiveZone,
    wardDistanceMeters: distanceMeters,
    priorityScore: computePriorityScore({ category, ward, reportCount: 1 }),
    slaHours,
    slaDeadline,
    evidenceHash: computeEvidenceHash({ title, category, lat, lng, createdAt }),
    auditLog: [
      { ts: createdAt, action: 'CREATED', detail: `Auto-routed to ${ward.id} (${ward.name})` }
    ]
  };

  tickets.unshift(newTicket);
  writeTickets(tickets);
  return { clustered: false, distanceMeters, ticket: newTicket };
}

function updateTicketStatus(id, status, note = '') {
  const allowed = ['OPEN', 'DISPATCHED', 'IN_PROGRESS', 'RESOLVED'];
  if (!allowed.includes(status)) {
    throw new Error(`Invalid status: ${status}`);
  }
  const tickets = readTickets();
  const ticket = tickets.find((t) => t.id === id);
  if (!ticket) return null;

  ticket.status = status;
  if (status === 'RESOLVED') {
    ticket.resolvedAt = new Date().toISOString();
  }
  ticket.auditLog.push({
    ts: new Date().toISOString(),
    action: `STATUS_${status}`,
    detail: note || `Transitioned to ${status} by ${ticket.assignedEngineer}`
  });

  writeTickets(tickets);
  return ticket;
}

module.exports = {
  readTickets,
  createOrClusterTicket,
  updateTicketStatus
};
