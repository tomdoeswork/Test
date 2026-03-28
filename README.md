# iPhone Network Debug Browser

A network admin debugging toolkit for inspecting HTTP traffic from an iPhone, with support for bypassing VPN on a per-app basis via MDM.

## Components

| Component | Purpose |
|---|---|
| `debug-browser/index.html` | Mobile web app — inspect requests/responses, headers, network info |
| `proxy-server/server.js` | Node.js proxy — enables full header inspection and bypasses browser CORS |
| `mdm/per-app-vpn.mobileconfig` | MDM profile template — excludes specific apps from VPN routing |

---

## Quick Start

### 1. Run the Proxy Server (on a machine in your network)

```bash
cd proxy-server
npm install
npm start
```

The server starts on `http://0.0.0.0:3000`. Note the machine's LAN IP (e.g. `192.168.1.50`).

### 2. Open the Debug Browser on iPhone

Serve `debug-browser/index.html` from the proxy machine:

```bash
# From the project root
npx serve . -l 8080
```

Then on iPhone Safari: `http://192.168.1.50:8080/debug-browser/index.html`

Enter the proxy address (`http://192.168.1.50:3000`) in the Proxy field to route requests through your server.

### 3. Configure Per-App VPN Bypass (MDM)

To have a specific app on the iPhone bypass your corporate VPN:

1. Edit `mdm/per-app-vpn.mobileconfig` — fill in your VPN server details and target app Bundle ID.
2. Sign and deploy the profile via your MDM server (Jamf, Mosyle, Kandji, etc.).
3. Apps listed in the profile will route through the VPN; unlisted apps use direct routing.

Alternatively, for quick testing without MDM:
- Go to **Settings → VPN** on the iPhone
- Disable VPN temporarily
- Use the debug browser to test direct connectivity

---

## Debug Browser Features

- **Response tab** — status code, response time, body preview
- **Headers tab** — full response headers (requires proxy)
- **Network tab** — device info, connection type, public IP detection
- **History tab** — last 50 requests with status and timing

## Proxy Server Endpoints

| Endpoint | Description |
|---|---|
| `GET /proxy?url=<url>` | Proxy a request, returns JSON with status/headers/body/timing |
| `GET /health` | Health check |

---

## Per-App VPN: How It Works on iOS

iOS supports **Per-App VPN** via MDM. When configured:

- Apps assigned a VPN UUID in their managed config → routed through VPN
- Apps **not** assigned → use default network routing (direct, bypassing VPN)

This lets you run a debug browser app outside the VPN tunnel while other apps remain protected.

See [Apple MDM Protocol Reference](https://developer.apple.com/documentation/devicemanagement) for full profile documentation.
