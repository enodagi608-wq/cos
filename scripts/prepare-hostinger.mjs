#!/usr/bin/env node
/**
 * Prepares Next.js standalone outputs for Hostinger Node.js / PM2 deployment.
 * In a monorepo, Next.js places server.js at:
 *   apps/<name>/.next/standalone/apps/<name>/server.js
 * Static assets and public folders must be copied alongside it so CSS, JS, fonts, and PWA icons load cleanly.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const apps = ['web', 'admin', 'marketing'];

function copyDirIfExists(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
  return true;
}

fs.mkdirSync(path.join(root, 'logs'), { recursive: true });

let readyCount = 0;
for (const app of apps) {
  const appDir = path.join(root, 'apps', app);
  const nextDir = path.join(appDir, '.next');
  const standaloneRoot = path.join(nextDir, 'standalone');
  const standaloneAppDir = path.join(standaloneRoot, 'apps', app);
  const serverEntry = fs.existsSync(path.join(standaloneAppDir, 'server.js'))
    ? path.join(standaloneAppDir, 'server.js')
    : path.join(standaloneRoot, 'server.js');

  if (!fs.existsSync(serverEntry)) {
    console.warn(`[hostinger-prepare] Skipping ${app}: standalone server.js not found (${serverEntry}). Run build first.`);
    continue;
  }

  const targetNextDir = fs.existsSync(path.join(standaloneAppDir, 'server.js'))
    ? path.join(standaloneAppDir, '.next')
    : path.join(standaloneRoot, '.next');
  const targetPublicDir = fs.existsSync(path.join(standaloneAppDir, 'server.js'))
    ? path.join(standaloneAppDir, 'public')
    : path.join(standaloneRoot, 'public');

  copyDirIfExists(path.join(nextDir, 'static'), path.join(targetNextDir, 'static'));
  copyDirIfExists(path.join(appDir, 'public'), targetPublicDir);

  if (fs.existsSync(path.join(root, '.env'))) {
    fs.copyFileSync(path.join(root, '.env'), path.join(path.dirname(serverEntry), '.env'));
  }

  readyCount += 1;
  console.log(`[hostinger-prepare] Prepared @cos/${app} -> ${path.relative(root, serverEntry)}`);
}

if (readyCount === 0) {
  console.error('[hostinger-prepare] No standalone builds found. Run "npm run build:all" first.');
  process.exit(1);
}
