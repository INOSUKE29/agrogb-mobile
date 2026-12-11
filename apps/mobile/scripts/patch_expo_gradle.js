const fs = require('fs');
const path = require('path');

const candidateNodeModulesRoots = [
    path.join(__dirname, '..', 'node_modules'),
    path.join(__dirname, '..', '..', '..', 'node_modules'),
];

function patchExpoModulesCoreGradle() {
    const filePath = candidateNodeModulesRoots
        .map((root) => path.join(root, 'expo-modules-core', 'android', 'ExpoModulesCorePlugin.gradle'))
        .find((p) => fs.existsSync(p));

    if (filePath) {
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
        console.error('❌ [CI] ExpoModulesCorePlugin.gradle não encontrado.');
        process.exit(1);
    } else {
        console.log('⚠️ ExpoModulesCorePlugin.gradle not found. Skipping patch.');
    }
}

function patchExpoSqliteInfiniteLoop() {
    const sqliteCppPath = candidateNodeModulesRoots
        .map((root) => path.join(root, 'expo-sqlite', 'android', 'src', 'main', 'cpp', 'SQLite3Wrapper.cpp'))
        .find((p) => fs.existsSync(p));

    if (!sqliteCppPath) {
        console.log('⚠️ expo-sqlite SQLite3Wrapper.cpp not found. Skipping patch.');
        return;
    }

    const content = fs.readFileSync(sqliteCppPath, 'utf8');
    // Bug upstream no expo-sqlite@13.4.0: no default do switch(sqlite3_step(statement)),
    // falta `hasMore = false;`, causando loop infinito em C++ e congelando a thread nativa
    // do SQLite em qualquer erro de execução (SQLITE_BUSY, SQLITE_CONSTRAINT, etc.).
    const buggyPattern = /default:\s*\{\s*error\s*=\s*convertSqlLiteErrorToString\(db\);\s*break;\s*\}/m;
    if (buggyPattern.test(content)) {
        const patched = content.replace(
            buggyPattern,
            `default: {\n      error = convertSqlLiteErrorToString(db);\n      hasMore = false;\n      break;\n    }`
        );
        fs.writeFileSync(sqliteCppPath, patched, 'utf8');
        console.log('✅ Patched expo-sqlite SQLite3Wrapper.cpp (fixed infinite loop on sqlite3_step error).');
    } else if (content.includes('convertSqlLiteErrorToString(db)') && content.includes('hasMore = false;')) {
        console.log('⚡ expo-sqlite SQLite3Wrapper.cpp already patched.');
    } else {
        console.log('⚠️ expo-sqlite SQLite3Wrapper.cpp has unexpected structure. Skipping patch.');
    }
}

patchExpoModulesCoreGradle();
patchExpoSqliteInfiniteLoop();
