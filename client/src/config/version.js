// Release version from the root package.json, injected at build time by
// vite.config.js. Falls back to 'dev' where the define is missing (e.g. tests).
/* global __APP_VERSION__ */
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
