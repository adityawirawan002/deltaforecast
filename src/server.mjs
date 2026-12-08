#!/usr/bin/env node
/**
 * Local Node server for DELTAFORECAST. Cloudflare Workers uses src/worker.mjs.
 * This file is never imported by the Worker bundle.
 */

import { createServer } from 'node:http';
import { handleRequest } from './app.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '127.0.0.1';

function toRequest(req) {
  const url = `http://${req.headers.host || `${host}:${port}`}${req.url || '/'}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else if (value != null) headers.set(key, value);
  }
  const method = req.method || 'GET';
  if (method === 'GET' || method === 'HEAD') return new Request(url, { method, headers });
  return new Request(url, {
    method,
    headers,
    body: req,
    duplex: 'half',
  });
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  try {
    const response = await handleRequest(toRequest(req), {});
    res.statusCode = response.status;
    for (const [key, value] of response.headers.entries()) res.setHeader(key, value);
    const buffer = Buffer.from(await response.arrayBuffer());
    res.end(buffer);
    console.log(`${req.method} ${req.url} ${response.status} ${Date.now() - started}ms ${buffer.length}b`);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'internal_error', message: String(error?.message || error) }));
    console.error(error);
  }
});

server.listen(port, host, () => {
  console.log(`DELTAFORECAST desk listening on http://${host}:${port}/?mode=live`);
});
