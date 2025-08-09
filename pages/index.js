import { useState } from 'react';

export default function Home() {
  const [lastFetch, setLastFetch] = useState('Never');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/refresh');
      const data = await res.json();
      if (data.success) {
        setLastFetch(new Date(data.lastFetch).toLocaleString());
      } else {
        setError(data.error);
      }
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  };

  return (
    <main style={{ fontFamily: 'sans-serif', maxWidth: 500, margin: '2em auto', background: '#f9f9f9', padding: '2em', borderRadius: 8 }}>
      <h2>CalDAV-ICS Bridge</h2>
      <p>Service is running.</p>
      <div style={{ margin: '1em 0' }}>
        <strong>ICS Feed:</strong> <a href="/api/calendar.ics" target="_blank">/api/calendar.ics</a>
      </div>
      <div style={{ margin: '1em 0' }}>
        <strong>Last fetch:</strong> <span>{loading ? 'Refreshing...' : error ? `Error: ${error}` : lastFetch}</span>
      </div>
      <button onClick={refresh} style={{ padding: '0.5em 1em', fontSize: '1em' }}>Manual Refresh</button>
    </main>
  );
}
