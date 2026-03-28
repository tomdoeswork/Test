/**
 * Debug Proxy Server
 * Proxies HTTP/HTTPS requests from the debug browser,
 * enabling full header inspection and bypassing browser CORS restrictions.
 *
 * Usage: node server.js
 * Default port: 3000 (override with PORT env var)
 */

const express = require('express');
const https = require('https');
const http = require('http');
const { URL } = require('url');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap on response body
const REQUEST_TIMEOUT_MS = 15000;

// Allow requests from the debug browser on the local network
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

/**
 * GET /proxy?url=<encoded-url>
 * Fetches the target URL and returns status, headers, body, and timing as JSON.
 */
app.get('/proxy', (req, res) => {
    const targetUrl = req.query.url;

    if (!targetUrl) {
        return res.status(400).json({ error: 'Missing required query parameter: url' });
    }

    let parsed;
    try {
        parsed = new URL(targetUrl);
    } catch {
        return res.status(400).json({ error: 'Invalid URL' });
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
        return res.status(400).json({ error: 'Only http and https URLs are supported' });
    }

    const lib = parsed.protocol === 'https:' ? https : http;
    const startTime = Date.now();

    const options = {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: {
            'User-Agent': 'NetworkDebugBrowser/1.0 (Admin Tool)',
            'Accept': '*/*',
            'Accept-Encoding': 'identity', // avoid compressed responses
        },
        timeout: REQUEST_TIMEOUT_MS,
    };

    const proxyReq = lib.request(options, (proxyRes) => {
        const chunks = [];
        let totalBytes = 0;
        let truncated = false;

        proxyRes.on('data', (chunk) => {
            if (totalBytes + chunk.length > MAX_BODY_BYTES) {
                chunks.push(chunk.slice(0, MAX_BODY_BYTES - totalBytes));
                totalBytes = MAX_BODY_BYTES;
                truncated = true;
                proxyReq.destroy();
            } else {
                chunks.push(chunk);
                totalBytes += chunk.length;
            }
        });

        proxyRes.on('end', () => {
            const elapsed = Date.now() - startTime;
            const body = Buffer.concat(chunks).toString('utf8');

            res.json({
                status: proxyRes.statusCode,
                statusText: proxyRes.statusMessage,
                headers: proxyRes.headers,
                body: truncated ? body + '\n\n[... response truncated at 512KB ...]' : body,
                timing: elapsed,
                url: targetUrl,
                truncated,
            });

            console.log(`[${new Date().toISOString()}] ${proxyRes.statusCode} ${targetUrl} (${elapsed}ms${truncated ? ', truncated' : ''})`);
        });
    });

    proxyReq.on('timeout', () => {
        proxyReq.destroy();
        res.status(504).json({
            error: `Request timed out after ${REQUEST_TIMEOUT_MS}ms`,
            timing: REQUEST_TIMEOUT_MS,
            url: targetUrl,
        });
    });

    proxyReq.on('error', (err) => {
        if (!res.headersSent) {
            res.status(502).json({
                error: err.message,
                timing: Date.now() - startTime,
                url: targetUrl,
            });
        }
        console.error(`[${new Date().toISOString()}] ERROR ${targetUrl}: ${err.message}`);
    });

    proxyReq.end();
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), port: PORT });
});

app.listen(PORT, '0.0.0.0', () => {
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    const ips = Object.values(nets).flat().filter(n => n.family === 'IPv4' && !n.internal).map(n => n.address);
    console.log(`Debug Proxy Server running on port ${PORT}`);
    console.log(`Local IPs: ${ips.join(', ')}`);
    console.log(`From iPhone, use: http://<ip>:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
});
