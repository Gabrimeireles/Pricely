import { defineConfig, devices } from '@playwright/test';

// Modo prova (scripts/proof.sh): grava vídeo, screenshot e trace de todo teste, desktop e celular.
const proofDir = process.env.PROOF_DIR;

// @real-api roda contra um backend de verdade (job web-e2e-real da CI): fora dele,
// os projetos mockados precisam pular esses specs, senao quebram sem backend no ar.
const realApiTag = /@real-api/;

const browserProjects = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] }, grepInvert: realApiTag },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grepInvert: realApiTag },
  { name: 'webkit', use: { ...devices['Desktop Safari'] }, grepInvert: realApiTag },
  { name: 'real-api', use: { ...devices['Desktop Chrome'] }, grep: realApiTag },
];

const proofProjects = [
  { name: 'proof-desktop', use: { ...devices['Desktop Chrome'], channel: 'chromium' }, grepInvert: realApiTag },
  { name: 'proof-mobile', use: { ...devices['Pixel 7'], channel: 'chromium' }, grepInvert: realApiTag },
];

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: {
    timeout: 5_000,
  },
  workers: proofDir ? 1 : 3,
  outputDir: proofDir ?? 'test-results',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    // Local sem o headless shell instalado: PW_CHANNEL=chromium usa o Chromium completo.
    channel: process.env.PW_CHANNEL,
    trace: proofDir ? 'on' : 'retain-on-failure',
    video: proofDir ? 'on' : 'off',
    screenshot: proofDir ? 'on' : 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: proofDir ? proofProjects : browserProjects,
});
