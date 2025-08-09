# CalDAV-ICS Bridge (Next.js)

A Next.js React app that fetches events from a CalDAV calendar and exposes them as a dynamic ICS feed, with a simple front-end UI. Ready for deployment on Vercel.

## Features
- React front-end UI at `/` with service status, ICS link, last fetch time/error, and manual refresh
- API endpoints:
  - `/api/calendar.ics` — serves ICS feed
  - `/api/refresh` — manual refresh/status
- Credentials stored securely via environment variables
- Minimal dependencies, zero-config Vercel deployment

## Setup & Deployment

### 1. Clone & Install
```
git clone <your-repo-url>
cd caldav-ics
npm install
```

### 2. Environment Variables
Create a `.env.local` file (or set these in Vercel dashboard):
```
CALDAV_URL=https://your-caldav-server.com/calendars/user/calendar/
CALDAV_USERNAME=your-username
CALDAV_PASSWORD=your-password
```
See `.env.example` for reference.

### 3. Local Development
```
npm run dev
```
Visit [http://localhost:3000](http://localhost:3000) for the UI.
ICS feed at [http://localhost:3000/api/calendar.ics](http://localhost:3000/api/calendar.ics)

### 4. Deploy to Vercel
- Push to GitHub and import the repo in Vercel
- Set the environment variables in Vercel project settings
- No extra setup required

## Usage
- Visit `/` for status and manual refresh
- Copy the `/api/calendar.ics` link for use in calendar apps

## Security
- Credentials are never hardcoded; always use environment variables
- Do not commit your `.env.local` file

## Troubleshooting
- If the ICS feed fails, check the UI for error status
- Ensure your CalDAV URL, username, and password are correct

## License
MIT
