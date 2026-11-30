const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { WARDS } = require('./spatial');
const { readTickets, createOrClusterTicket, updateTicketStatus } = require('./store');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function computeMetrics(tickets) {
  const now = Date.now();
  const total = tickets.length;
  const openCount = tickets.filter((t) => t.status !== 'RESOLVED').length;
  const resolvedCount = tickets.filter((t) => t.status === 'RESOLVED').length;
  const totalReports = tickets.reduce((acc, t) => acc + (t.reportCount || 1), 0);
  const deduplicatedCount = totalReports - total;
  const breachedCount = tickets.filter(
    (t) => t.status !== 'RESOLVED' && new Date(t.slaDeadline).getTime() < now
  ).length;

  return {
    totalTickets: total,
    openTickets: openCount,
    resolvedTickets: resolvedCount,
    deduplicatedReports: deduplicatedCount,
    slaBreached: breachedCount,
    slaCompliancePct: total ? Math.round(((total - breachedCount) / total) * 100) : 100
  };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'janmarg-triage-engine', ts: new Date().toISOString() });
    }

    if (pathname === '/api/wards' && req.method === 'GET') {
      const city = parsedUrl.searchParams.get('city');
      const filtered = city ? WARDS.filter((w) => w.city.toLowerCase() === city.toLowerCase()) : WARDS;
      return sendJson(res, 200, { wards: filtered });
    }

    if (pathname === '/api/tickets' && req.method === 'GET') {
      const city = parsedUrl.searchParams.get('city');
      const status = parsedUrl.searchParams.get('status');
      let tickets = readTickets();
      if (city && city !== 'ALL') {
        tickets = tickets.filter((t) => t.city.toLowerCase() === city.toLowerCase());
      }
      if (status && status !== 'ALL') {
        tickets = tickets.filter((t) => t.status === status);
      }
      tickets.sort((a, b) => b.priorityScore - a.priorityScore);
      return sendJson(res, 200, { tickets, metrics: computeMetrics(tickets) });
    }

    if (pathname === '/api/tickets' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.title || !body.category || typeof body.lat !== 'number' || typeof body.lng !== 'number') {
        return sendJson(res, 400, { error: 'Required fields: title, category, lat (number), lng (number)' });
      }
      const result = createOrClusterTicket(body);
      return sendJson(res, result.clustered ? 200 : 201, result);
    }

    if (pathname.startsWith('/api/tickets/') && pathname.endsWith('/status') && req.method === 'PATCH') {
      const parts = pathname.split('/');
      const ticketId = parts[3];
      const body = await readBody(req);
      const updated = updateTicketStatus(ticketId, body.status, body.note);
      if (!updated) return sendJson(res, 404, { error: 'Ticket not found' });
      return sendJson(res, 200, { ticket: updated });
    }

    // Static file serving
    let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`JanMarg server running on http://localhost:${PORT}`);
});
