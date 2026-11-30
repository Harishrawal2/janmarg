# JanMarg

Deterministic Spatial Grievance Triage & SLA Dispatch Engine for Uttar Pradesh Municipal Corporations (Kanpur, Lucknow, Varanasi).

Built for **Hack Uttar Pradesh 2026** — Track: *Spatial Web & Smart Civic Infrastructure* (Team: `RawalDev`).

## Core Engineering Capabilities
- **Spatial Ward Routing (`server/spatial.js`):** Haversine distance matching routes incoming citizen coordinates (`lat`, `lng`) to the nearest municipal ward and assigns the responsible ward engineer.
- **250m Duplicate Clustering:** Automatically merges incoming reports within a 250-meter radius of an active ticket in the same category, eliminating duplicate field dispatches and boosting priority.
- **Deterministic Priority Scoring:** Computes `min(100, round(baseSeverity * zoneMultiplier + clusterBoost))` based on sensitive-zone proximity (hospitals, schools, transit hubs).
- **Evidence Integrity & Audit Trail:** Generates a SHA-256 evidence digest per ticket and appends immutable status transition logs.

## Running Locally
```bash
npm test
npm start
```
Open `http://localhost:3000`.
