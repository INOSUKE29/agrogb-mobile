// Learn more https://docs.expo.io/guides/customizing-metro
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

// Workaround Windows + Node 20+/24 + Expo SDK 50:
// Remove módulos builtin com ":" (ex: node:sea, node:sqlite, node:test) do NODE_STDLIB_MODULES
// para evitar ENOENT em mkdir('.expo/metro/externals/node:sea') no Windows.
if (process.platform === 'win32') {
    for (const key of Object.keys(require.cache)) {
        if (key.endsWith('metro\\externals.js') || key.endsWith('metro/externals.js')) {
            const mod = require.cache[key]?.exports;
            if (Array.isArray(mod?.NODE_STDLIB_MODULES)) {
                for (let i = mod.NODE_STDLIB_MODULES.length - 1; i >= 0; i--) {
                    if (String(mod.NODE_STDLIB_MODULES[i]).includes(':')) {
                        mod.NODE_STDLIB_MODULES.splice(i, 1);
                    }
                }
            }
        }
    }
}

const monorepoRoot = path.resolve(__dirname, '../..');
const packagesDir = path.resolve(monorepoRoot, 'packages');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Habilita importação real dos pacotes compartilhados do monorepo (@agrogb/*)
// e compatibilidade com symlinks pnpm no desenvolvimento local + npm ci isolado no GitHub Actions
const rootNodeModules = path.resolve(monorepoRoot, 'node_modules');
config.watchFolders = Array.from(
    new Set([...(config.watchFolders || []), packagesDir, rootNodeModules])
).filter((dir) => fs.existsSync(dir));
config.resolver.unstable_enableSymlinks = true;
config.resolver.nodeModulesPaths = Array.from(
    new Set([
        path.resolve(__dirname, 'node_modules'),
        ...(config.resolver.nodeModulesPaths || []),
        rootNodeModules,
    ])
).filter((dir) => fs.existsSync(dir));

// WORKAROUND MÁXIMO PRO WINDOWS (node:sea) + Aliases Monorepo
config.resolver.extraNodeModules = {
    ...config.resolver.extraNodeModules,
    'node:sea': require.resolve('./mock-sea.js'),
    'crypto': require.resolve('./mock-crypto.js'),
    '@agrogb/types': path.resolve(packagesDir, 'types'),
    '@agrogb/shared': path.resolve(packagesDir, 'shared'),
    '@agrogb/ui': path.resolve(packagesDir, 'ui'),
};

module.exports = config;
