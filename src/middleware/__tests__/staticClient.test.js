const express = require('express');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { staticClient, IMMUTABLE, REVALIDATE } = require('../staticClient');

let dir;
let server;

function get(path_) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: server.address().port, path: path_ }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
    }).on('error', reject);
  });
}

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'habits-static-'));
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><p>app</p>');
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
  fs.writeFileSync(path.join(dir, 'sw.js'), 'self.addEventListener("fetch", () => {})');
  fs.writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');

  const app = express();
  app.use(staticClient(dir));
  app.use((req, res) => res.status(404).json({ error: 'not found' }));
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('staticClient', () => {
  test('hashed assets are cached for a year as immutable', async () => {
    const res = await get('/assets/index-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(IMMUTABLE);
  });

  test.each(['/', '/index.html', '/manifest.json'])('%s is revalidated on every load', async (p) => {
    const res = await get(p);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(REVALIDATE);
  });

  // The service worker must always be revalidated, or browsers could keep an
  // old one and never see a new release.
  test('the service worker is served and never cached as immutable', async () => {
    const res = await get('/sw.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.headers['cache-control']).toBe(REVALIDATE);
  });

  test('client routes fall back to index.html, revalidated', async () => {
    const res = await get('/progress');
    expect(res.status).toBe(200);
    expect(res.body).toContain('app');
    expect(res.headers['cache-control']).toBe(REVALIDATE);
  });

  test('a missing asset is not cached as immutable', async () => {
    const res = await get('/assets/index-old999.js');
    expect(res.headers['cache-control']).not.toBe(IMMUTABLE);
  });

  test('API paths pass through', async () => {
    const res = await get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['cache-control']).toBeUndefined();
  });
});
