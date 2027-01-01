import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const OUT = resolve(import.meta.dirname, 'dist');

// Writes sw.js, which keeps the whole game on the device so it opens without a connection.
// The cache is named after the contents of every file, so each new version gets a new name, and that is what tells installed copies to update.
// Don't rename sw.js or the 'critter-crate-' prefix: copies already on people's phones look for both.
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    closeBundle() {
      const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
        .filter(f => f.isFile())
        .map(f => relative(OUT, join(f.parentPath, f.name)).replace(/\\/g, '/'))
        .filter(f => f !== 'sw.js' && f !== '.nojekyll' && f !== 'preview.jpg' && !f.startsWith('licenses'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(OUT, f)));
      const name = 'critter-crate-' + hash.digest('hex').slice(0, 10);
      const list = JSON.stringify(['./', ...files.filter(f => f !== 'index.html')]);
      writeFileSync(
        join(OUT, 'sw.js'),
        `// Keeps the whole game on the device so it opens without a connection. The name changes with every new version, which refreshes the copy.
const NAME = '${name}', FILES = ${list};
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('critter-crate-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
`
      );
      this.info(`offline copy ${name}, ${files.length} files`);
    }
  };
}

export default defineConfig({
  root: 'src',
  base: './', // the game lives at /critter-crate/ on GitHub Pages; relative addresses work there and anywhere else
  publicDir: '../public',
  plugins: [offlineCopy()],
  build: {
    outDir: OUT,
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,
    cssMinify: false, // the styles are tuned on a real iPhone, so they ship exactly as written
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      // Plain names instead of hashed ones: a cached older page can then still find its files after an update.
      output: {
        entryFileNames: 'game.js',
        chunkFileNames: '[name].js',
        assetFileNames: info => (info.names.includes('index.css') ? 'style.css' : '[name][extname]')
      }
    }
  },
  test: { root: import.meta.dirname, include: ['tests/{unit,balance}/**/*.test.ts'] }
});
