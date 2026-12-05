const fs = require('fs');
const path = require('path');

const filePath = path.join(
    __dirname,
    '..',
    'node_modules',
    'expo-modules-core',
    'android',
    'ExpoModulesCorePlugin.gradle'
);

if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');

    // Fix for "Could not get unknown property 'release' for SoftwareComponent container"
    // We comment out the 'from components.release' line since we don't publish expo-modules-core
    if (content.includes('from components.release') && !content.includes('// from components.release')) {
        const patched = content.replace(/from components\.release/g, '// from components.release');
        fs.writeFileSync(filePath, patched, 'utf8');
        console.log('✅ Patched ExpoModulesCorePlugin.gradle to prevent SoftwareComponent release error.');
    } else {
        console.log('⚡ ExpoModulesCorePlugin.gradle already patched or not affected.');
    }
} else if (process.env.CI === 'true') {
    console.error('❌ [CI] ExpoModulesCorePlugin.gradle não encontrado em:', filePath);
    process.exit(1);
} else {
    console.log('⚠️ ExpoModulesCorePlugin.gradle not found. Skipping patch.');
}
