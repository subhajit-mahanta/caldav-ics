const fetch = require('node-fetch');
const xml2js = require('xml2js');
require('dotenv').config();

let lastFetch = null;
let lastError = null;
let cachedEvents = null;
let cachedICS = null;
let cacheTime = null;
const CACHE_DURATION = 60 * 1000;

async function fetchCalDAVEvents() {
  const url = process.env.CALDAV_URL;
  const username = process.env.CALDAV_USERNAME;
  const password = process.env.CALDAV_PASSWORD;
  if (!url || !username || !password) throw new Error('Missing CalDAV credentials');

  const headers = {
    'Authorization': 'Basic ' + Buffer.from(username + ':' + password).toString('base64'),
    'Depth': '1',
    'Content-Type': 'application/xml; charset=utf-8'
  };
  const body = `<?xml version="1.0" encoding="UTF-8"?>
    <c:calendar-query xmlns:c="urn:ietf:params:xml:ns:caldav">
      <d:prop xmlns:d="DAV:">
        <d:getetag/>
        <c:calendar-data/>
      </d:prop>
      <c:filter>
        <c:comp-filter name="VCALENDAR"/>
      </c:filter>
    </c:calendar-query>`;

  const response = await fetch(url, {
    method: 'REPORT',
    headers,
    body
  });
  if (!response.ok) throw new Error('CalDAV fetch failed: ' + response.status);
  const xml = await response.text();
  const result = await xml2js.parseStringPromise(xml);
  const events = [];
  try {
    const responses = result['d:multistatus']['d:response'] || [];
    for (const res of responses) {
      const calData = res['d:propstat'][0]['d:prop'][0]['cal:calendar-data']?.[0];
      if (calData && calData.includes('BEGIN:VEVENT')) {
        events.push(calData);
      }
    }
  } catch (e) {
    throw new Error('Failed to parse CalDAV response');
  }
  return events;
}

function generateICS(events) {
  if (!events.length) return '';
  let ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//caldav-ics-bridge//EN\r\n';
  for (const event of events) {
    ics += event.trim().replace(/\n/g, '\r\n') + '\r\n';
  }
  ics += 'END:VCALENDAR\r\n';
  return ics;
}

async function updateCache() {
  try {
    const events = await fetchCalDAVEvents();
    cachedEvents = events;
    cachedICS = generateICS(events);
    lastFetch = new Date();
    lastError = null;
    cacheTime = Date.now();
  } catch (err) {
    lastError = err.message;
    lastFetch = null;
    cachedEvents = null;
    cachedICS = null;
    cacheTime = Date.now();
  }
}

module.exports = async (req, res) => {
  const { url } = req;
  if (url.startsWith('/api/calendar.ics')) {
    if (!cachedICS || Date.now() - cacheTime > CACHE_DURATION) {
      await updateCache();
    }
    if (cachedICS) {
      res.setHeader('Content-Type', 'text/calendar');
      res.end(cachedICS);
    } else {
      res.statusCode = 500;
      res.end('Error fetching calendar: ' + lastError);
    }
    return;
  }
  if (url.startsWith('/api/refresh')) {
    await updateCache();
    if (cachedICS) {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, lastFetch }));
    } else {
      res.statusCode = 500;
      res.end(JSON.stringify({ success: false, error: lastError }));
    }
    return;
  }
 
  res.setHeader('Content-Type', 'text/html');
  res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>CalDAV-ICS Bridge</title>
  <style>
    body { font-family: sans-serif; max-width: 500px; margin: 2em auto; background: #f9f9f9; padding: 2em; border-radius: 8px; }
    .status { margin: 1em 0; }
    button { padding: 0.5em 1em; font-size: 1em; }
    a { word-break: break-all; }
  </style>
</head>
<body>
  <h2>CalDAV-ICS Bridge</h2>
  <p>Service is running.</p>
  <div class="status">
    <strong>ICS Feed:</strong> <a href="/api/calendar.ics" target="_blank">/api/calendar.ics</a>
  </div>
  <div class="status">
    <strong>Last fetch:</strong> <span id="lastFetch">${lastFetch ? lastFetch.toLocaleString() : lastError ? 'Error: ' + lastError : 'Never'}</span>
  </div>
  <button onclick="refresh()">Manual Refresh</button>
  <script>
    async function refresh() {
      document.getElementById('lastFetch').textContent = 'Refreshing...';
      try {
        const res = await fetch('/api/refresh');
        const data = await res.json();
        if (data.success) {
          document.getElementById('lastFetch').textContent = new Date(data.lastFetch).toLocaleString();
        } else {
          document.getElementById('lastFetch').textContent = 'Error: ' + data.error;
        }
      } catch (e) {
        document.getElementById('lastFetch').textContent = 'Error: ' + e.message;
      }
    }
  </script>
</body>
</html>`);
}
