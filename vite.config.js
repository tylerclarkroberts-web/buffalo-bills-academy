import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

// Fly's proxy doesn't compress: gzip the big files once at build time (streamed, so the build box's memory stays flat)
// and let the server stream the .gz straight from disk (server/app.js, gzFrom): the Hall of Doors' Nanosaur and Doom
// builds, and the app's own bundles.
export const NANO_PRECOMPRESS = ['Nanosaur.data', 'Nanosaur.wasm', 'Nanosaur.js'];
export const DOOM_PRECOMPRESS = ['freedoom1.wad', 'websockets-doom.wasm', 'websockets-doom.js'];
const ASSET_PRECOMPRESS = /\.(js|css|wasm|svg)$/;
function precompress() {
  let outDir = '';
  return {
    name: 'bba-precompress',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    async closeBundle() {
      const assets = path.join(outDir, 'assets');
      const files = [...NANO_PRECOMPRESS.map((f) => path.join(outDir, 'nanosaur', f)), ...DOOM_PRECOMPRESS.map((f) => path.join(outDir, 'doom', f)),
        ...(fs.existsSync(assets) ? fs.readdirSync(assets).filter((f) => ASSET_PRECOMPRESS.test(f)).map((f) => path.join(assets, f)) : [])];
      for (const src of files) {
        if (!fs.existsSync(src)) continue;
        await pipeline(fs.createReadStream(src), zlib.createGzip({ level: 9 }), fs.createWriteStream(`${src}.gz`));
      }
    },
  };
}

export default defineConfig({
  root: 'client',
  plugins: [react(), precompress()],
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 700 },
  server: { proxy: { '/api': { target: 'http://localhost:3000', ws: true } } },
});
