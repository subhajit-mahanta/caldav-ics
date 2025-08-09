require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const ical = require('ical-generator');
const xml2js = require('xml2js');

const app = express();
const PORT = process.env.PORT || 3000;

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

app.get('/calendar.ics', async (req, res) => {
  if (!cachedICS || Date.now() - cacheTime > CACHE_DURATION) {
    await updateCache();
  }
  if (cachedICS) {
    res.set('Content-Type', 'text/calendar');
    res.send(cachedICS);
  } else {
    res.status(500).send('Error fetching calendar: ' + lastError);
  }
});

app.get('/refresh', async (req, res) => {
  await updateCache();
  if (cachedICS) {
    res.json({ success: true, lastFetch });
  } else {
    res.status(500).json({ success: false, error: lastError });
  }
});

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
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
    <strong>ICS Feed:</strong> <a href="/calendar.ics" target="_blank">/calendar.ics</a>
  </div>
  <div class="status">
    <strong>Last fetch:</strong> <span id="lastFetch">${lastFetch ? lastFetch.toLocaleString() : lastError ? 'Error: ' + lastError : 'Never'}</span>
  </div>
  <button onclick="refresh()">Manual Refresh</button>
  <script>
    async function refresh() {
      document.getElementById('lastFetch').textContent = 'Refreshing...';
      try {
        const res = await fetch('/refresh');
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
});

app.listen(PORT, () => {
  console.log(`CalDAV-ICS Bridge running on port ${PORT}`);
});
