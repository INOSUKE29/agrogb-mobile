// Learn more https://docs.expo.io/guides/customizing-metro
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

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// WORKAROUND MÁXIMO PRO WINDOWS (node:sea)
config.resolver.extraNodeModules = {
    ...config.resolver.extraNodeModules,
    'node:sea': require.resolve('./mock-sea.js'),
    'crypto': require.resolve('./mock-crypto.js'),
};

module.exports = config;
