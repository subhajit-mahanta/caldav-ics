import fetch from 'node-fetch';
import xml2js from 'xml2js';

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

export default async function handler(req, res) {
  try {
    const events = await fetchCalDAVEvents();
    cachedEvents = events;
    cachedICS = generateICS(events);
    lastFetch = new Date();
    lastError = null;
    cacheTime = Date.now();
    res.status(200).json({ success: true, lastFetch });
  } catch (err) {
    lastError = err.message;
    lastFetch = null;
    cachedEvents = null;
    cachedICS = null;
    cacheTime = Date.now();
    res.status(500).json({ success: false, error: lastError });
  }
}
