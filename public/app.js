const state = {
  wards: [],
  tickets: [],
  metrics: null
};

const CITY_BOXES = {
  Kanpur: { x: 20, y: 20, w: 190, h: 280, label: 'KANPUR NAGAR NIGAM' },
  Lucknow: { x: 225, y: 20, w: 190, h: 280, label: 'LUCKNOW NAGAR NIGAM' },
  Varanasi: { x: 430, y: 20, w: 190, h: 280, label: 'VARANASI NAGAR NIGAM' }
};

function formatRemaining(deadlineIso, status) {
  if (status === 'RESOLVED') return 'Closed within SLA';
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  const hrs = Math.round((diffMs / 3600000) * 10) / 10;
  return hrs >= 0 ? `${hrs}h left` : `BREACHED (${Math.abs(hrs)}h ago)`;
}

function statusClass(status) {
  if (status === 'OPEN') return 'pill-open';
  if (status === 'DISPATCHED') return 'pill-dispatched';
  if (status === 'IN_PROGRESS') return 'pill-progress';
  return 'pill-resolved';
}

function renderKpis(metrics) {
  const el = document.getElementById('kpiStrip');
  el.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Active Tickets</div>
      <div class="kpi-val">${metrics.openTickets}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Resolved</div>
      <div class="kpi-val" style="color:#047857;">${metrics.resolvedTickets}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Duplicates Clustered</div>
      <div class="kpi-val" style="color:#0f4c81;">${metrics.deduplicatedReports}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">SLA Breached</div>
      <div class="kpi-val" style="color:${metrics.slaBreached > 0 ? '#b91c1c' : '#0f172a'};">${metrics.slaBreached}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">SLA Compliance</div>
      <div class="kpi-val">${metrics.slaCompliancePct}%</div>
    </div>
  `;
}

function renderWardMap() {
  const svg = document.getElementById('wardMap');
  const cityFilter = document.getElementById('cityFilter').value;

  const grouped = { Kanpur: [], Lucknow: [], Varanasi: [] };
  for (const w of state.wards) {
    if (grouped[w.city]) grouped[w.city].push(w);
  }

  let html = '';
  for (const [city, box] of Object.entries(CITY_BOXES)) {
    const dimmed = cityFilter !== 'ALL' && cityFilter !== city ? 'opacity="0.35"' : '';
    html += `<g ${dimmed}>
      <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="6" fill="#ffffff" stroke="#cbd5e1" />
      <text x="${box.x + 12}" y="${box.y + 22}" font-size="10" font-weight="700" fill="#475569">${box.label}</text>`;

    const wards = grouped[city] || [];
    wards.forEach((ward, idx) => {
      const cy = box.y + 58 + idx * 54;
      const cx = box.x + 28;
      const activeCount = state.tickets.filter((t) => t.wardId === ward.id && t.status !== 'RESOLVED').length;
      const dotColor = activeCount > 0 ? '#0f4c81' : '#047857';

      html += `
        <g class="ward-node" data-ward-id="${ward.id}" style="cursor:pointer;">
          <rect x="${box.x + 12}" y="${cy - 18}" width="${box.w - 24}" height="42" rx="5" fill="#f8fafc" stroke="#e2e8f0" />
          <circle cx="${cx}" cy="${cy + 3}" r="7" fill="${dotColor}" />
          <text x="${cx + 16}" y="${cy}" font-size="11.5" font-weight="700" fill="#0f172a">${ward.name}</text>
          <text x="${cx + 16}" y="${cy + 14}" font-size="10" fill="#64748b">${ward.id} · ${activeCount} active</text>
        </g>`;
    });

    html += `</g>`;
  }

  svg.innerHTML = html;
  svg.querySelectorAll('.ward-node').forEach((node) => {
    node.addEventListener('click', () => {
      const ward = state.wards.find((w) => w.id === node.dataset.wardId);
      if (!ward) return;
      document.getElementById('issueCity').value = ward.city;
      document.getElementById('issueLat').value = ward.lat.toFixed(4);
      document.getElementById('issueLng').value = ward.lng.toFixed(4);
    });
  });
}

function renderTickets() {
  const list = document.getElementById('ticketList');
  document.getElementById('queueCount').textContent = `${state.tickets.length} Tickets`;

  if (!state.tickets.length) {
    list.innerHTML = `<p class="muted">No tickets match the current filter.</p>`;
    return;
  }

  list.innerHTML = state.tickets
    .map((t) => {
      const nextActions = [];
      if (t.status === 'OPEN') nextActions.push(`<button class="btn-sm" data-id="${t.id}" data-next="DISPATCHED">Dispatch Crew</button>`);
      if (t.status === 'DISPATCHED') nextActions.push(`<button class="btn-sm" data-id="${t.id}" data-next="IN_PROGRESS">Start Field Work</button>`);
      if (t.status !== 'RESOLVED') nextActions.push(`<button class="btn-sm" data-id="${t.id}" data-next="RESOLVED">Mark Resolved</button>`);

      return `
        <article class="ticket-card">
          <div class="ticket-top">
            <span class="ticket-id">${t.id} · Priority ${t.priorityScore}/100</span>
            <span class="pill ${statusClass(t.status)}">${t.status.replace('_', ' ')}</span>
          </div>
          <div class="ticket-title">${t.title}</div>
          <div class="ticket-meta">
            <span><strong>Ward:</strong> ${t.wardId} (${t.wardName}, ${t.city})</span>
            <span><strong>Engineer:</strong> ${t.assignedEngineer}</span>
            <span><strong>Reports:</strong> ${t.reportCount} clustered</span>
            <span><strong>SLA:</strong> ${formatRemaining(t.slaDeadline, t.status)}</span>
            <span><strong>Hash:</strong> <code>${t.evidenceHash}</code></span>
          </div>
          <div class="ticket-actions">
            <span class="muted">Zone: ${t.sensitiveZone}</span>
            <div style="display:flex; gap:8px;">${nextActions.join('')}</div>
          </div>
        </article>`;
    })
    .join('');

  list.querySelectorAll('button[data-next]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const status = btn.dataset.next;
      await fetch(`/api/tickets/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await loadData();
    });
  });
}

async function loadData() {
  const city = document.getElementById('cityFilter').value;
  const status = document.getElementById('statusFilter').value;

  const [wardsRes, ticketsRes] = await Promise.all([
    fetch('/api/wards'),
    fetch(`/api/tickets?city=${encodeURIComponent(city)}&status=${encodeURIComponent(status)}`)
  ]);
  const wardsJson = await wardsRes.json();
  const ticketsJson = await ticketsRes.json();

  state.wards = wardsJson.wards;
  state.tickets = ticketsJson.tickets;
  state.metrics = ticketsJson.metrics;

  renderKpis(state.metrics);
  renderWardMap();
  renderTickets();
}

document.getElementById('cityFilter').addEventListener('change', loadData);
document.getElementById('statusFilter').addEventListener('change', loadData);

document.getElementById('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('formFeedback');
  const payload = {
    title: document.getElementById('issueTitle').value,
    category: document.getElementById('issueCategory').value,
    city: document.getElementById('issueCity').value,
    lat: Number(document.getElementById('issueLat').value),
    lng: Number(document.getElementById('issueLng').value)
  };

  const res = await fetch('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();

  feedback.hidden = false;
  if (data.clustered) {
    feedback.textContent = `Clustered into existing ticket ${data.ticket.id} (${data.distanceMeters}m away). Priority raised to ${data.ticket.priorityScore}/100.`;
  } else {
    feedback.textContent = `Created ${data.ticket.id} and routed to ${data.ticket.wardId} (${data.ticket.wardName}) · Engineer: ${data.ticket.assignedEngineer}.`;
  }
  document.getElementById('issueTitle').value = '';
  await loadData();
});

loadData();
