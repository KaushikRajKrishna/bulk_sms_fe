# SMS Gateway — Backend

Express.js API server + MongoDB worker for the Bulk SMS system.

## Prerequisites

- Node.js v18+
- MongoDB (local or Atlas)
- Android phone running an SMS Gateway app (e.g. SMS Gateway for Android)

## Setup

```bash
npm install
```

Create a `.env` file in this folder:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
NODE_ENV=development
```

## Running

The backend requires **two terminals** running simultaneously.

### Terminal 1 — API Server

```bash
npm run server
```

Starts the Express API on `http://localhost:5000`. Uses nodemon so it auto-restarts on file changes.

### Terminal 2 — SMS Worker

```bash
npm run worker
```

Polls MongoDB every 3 seconds for queued SMS jobs and sends them through the configured gateway devices.

> **Important:** Messages will stay stuck in `queued` status if the worker is not running.

### Production (no auto-restart)

```bash
npm start
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/devices` | List all devices |
| POST | `/api/devices` | Add a new device |
| PUT | `/api/devices/:id` | Update a device |
| DELETE | `/api/devices/:id` | Delete a device |
| GET | `/api/devices/test/:deviceId` | Test device connection |
| POST | `/api/send-sms` | Queue SMS messages |
| GET | `/api/logs` | View SMS logs |
| GET | `/api/stats` | View dashboard stats |
| GET | `/health` | Health check |

## Gateway URL Format

Use the phone's **Wi-Fi IP** (found in Settings → Wi-Fi → tap network → IP address):

```
http://192.168.1.xxx:8080
```

Do **not** use mobile data IPs (`100.x.x.x`) — they are carrier-grade NAT and unreachable from your server.
