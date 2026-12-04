#!/usr/bin/env node
/**
 * AgroGB Mobile — Gate de Validação Local Pré-Push (PowerShell / Linux)
 * Executa os 5 gates obrigatórios antes de enviar alterações para o GitHub:
 *   1. Ambiente (Node >= 20, npm, lockfile)
 *   2. Lint e Testes (ESLint + Jest --runInBand --ci)
 *   3. Saúde Expo (expo-doctor + expo install --check)
 *   4. Bundle Android (expo export --platform android com limpeza garantida)
 *   5. Revisão de git status e workflow (.github/workflows/build-apk.yml)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const MOBILE_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(MOBILE_DIR, '..', '..');
const IS_WIN = process.platform === 'win32';
const EXPORT_ONLY = process.argv.includes('--export-only');

function localBin(name) {
  return path.join(MOBILE_DIR, 'node_modules', '.bin', IS_WIN ? `${name}.cmd` : name);
}

function run(cmd, args, cwd = MOBILE_DIR) {
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: IS_WIN && /\.(cmd|bat)$/i.test(cmd),
    env: {
      ...process.env,
      CI: 'true',
      NPM_CONFIG_WORKSPACE: '',
    },
  });
}

function gate1Ambiente() {
  console.log('\n[Gate 1/5] Validando ambiente (Node >= 20 e lockfile)...');
  const major = Number(process.versions.node.split('.')[0]);
  if (Number.isNaN(major) || major < 20) {
    throw new Error(`Node >= 20 exigido. Versão atual: ${process.versions.node}`);
  }
  const lockfile = path.join(MOBILE_DIR, 'package-lock.json');
  if (!fs.existsSync(lockfile)) {
    throw new Error('apps/mobile/package-lock.json não encontrado.');
  }
  console.log(`OK: Node v${process.versions.node} e package-lock.json presentes.`);
}

function gate2LintTest() {
  console.log('\n[Gate 2/5] Executando ESLint e Jest...');
  run(localBin('eslint'), ['.']);
  run(localBin('jest'), ['--runInBand', '--ci']);
}

function gate3ExpoHealth() {
  console.log('\n[Gate 3/5] Executando expo-doctor e expo install --check...');
  run(IS_WIN ? 'npx.cmd' : 'npx', ['--yes', 'expo-doctor']);
  run(localBin('expo'), ['install', '--check']);
}

function gate4ExportAndroid() {
  console.log('\n[Gate 4/5] Validando bundle JS Android (expo export)...');
  const outDir = path.join(os.tmpdir(), `agrogb-bundle-check-${Date.now()}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  try {
    run(localBin('expo'), ['export', '--platform', 'android', '--output-dir', outDir]);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  console.log('OK: Bundle Android validado e diretório temporário limpo.');
}

function gate5GitWorkflow() {
  console.log('\n[Gate 5/5] Revisando git status e workflow principal...');
  const workflowPath = path.join(REPO_ROOT, '.github', 'workflows', 'build-apk.yml');
  if (!fs.existsSync(workflowPath)) {
    throw new Error('Workflow .github/workflows/build-apk.yml não encontrado.');
  }
  run('git', ['status', '--short'], REPO_ROOT);
}

try {
  if (EXPORT_ONLY) {
    gate4ExportAndroid();
  } else {
    gate1Ambiente();
    gate2LintTest();
    gate3ExpoHealth();
    gate4ExportAndroid();
    gate5GitWorkflow();
    console.log('\nTodos os 5 gates passaram com sucesso.');
  }
} catch (err) {
  console.error('\nGate bloqueado:', err.message || err);
  process.exit(1);
}
