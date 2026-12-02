const express = require('express');
const path = require('path');

// Vite puts content-hashed files in /assets: a new build gets new file names,
// so they can be cached for good. Everything else (index.html, manifest.json,
// icons) keeps a name across releases and must be revalidated, so a new
// release is picked up on the next load.
const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'no-cache';

function staticClient(publicDir) {
  const router = express.Router();
  const indexFile = path.join(publicDir, 'index.html');

  router.use('/assets', express.static(path.join(publicDir, 'assets'), {
    setHeaders: (res) => res.setHeader('Cache-Control', IMMUTABLE)
  }));

  router.use(express.static(publicDir, {
    setHeaders: (res) => res.setHeader('Cache-Control', REVALIDATE)
  }));

  // SPA fallback: any non-API route gets index.html.
  router.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', REVALIDATE);
    res.sendFile(indexFile);
  });

  return router;
}

module.exports = { staticClient, IMMUTABLE, REVALIDATE };
