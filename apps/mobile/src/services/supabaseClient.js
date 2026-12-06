import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import 'react-native-url-polyfill/auto'; // Required for Supabase in React Native
import {
    APP_ENV,
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    isSupabaseConfigured,
} from '../config/env';

// Placeholders inofensivos usados apenas para impedir crash síncrono de importação
// quando o módulo é carregado em testes unitários sem arquivo .env
const EFFECTIVE_SUPABASE_URL = SUPABASE_URL || 'https://missing-env.supabase.invalid';
const EFFECTIVE_SUPABASE_ANON_KEY = SUPABASE_ANON_KEY || 'missing-anon-key';

// Limite seguro abaixo dos 2048 bytes do expo-secure-store no Android/iOS
const SECURE_STORE_CHUNK_BYTES = 1800;
const CHUNKS_META_SUFFIX = '.__chunks';
const CHUNK_ITEM_PREFIX = '.__chunk_';

const getUtf8ByteLength = (str) => {
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code < 0x80) bytes += 1;
        else if (code < 0x800) bytes += 2;
        else if (code >= 0xd800 && code <= 0xdbff) {
            bytes += 4;
            i++; // par substituto (surrogate pair)
        } else bytes += 3;
    }
    return bytes;
};

const splitIntoUtf8Chunks = (str, maxBytes) => {
    const chunks = [];
    let current = '';
    let currentBytes = 0;

    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        let char = str[i];
        let charBytes = 1;

        if (code < 0x80) {
            charBytes = 1;
        } else if (code < 0x800) {
            charBytes = 2;
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
            char = str.slice(i, i + 2);
            charBytes = 4;
            i++;
        } else {
            charBytes = 3;
        }

        if (currentBytes + charBytes > maxBytes && current.length > 0) {
            chunks.push(current);
            current = char;
            currentBytes = charBytes;
        } else {
            current += char;
            currentBytes += charBytes;
        }
    }

    if (current.length > 0) {
        chunks.push(current);
    }

    return chunks;
};

const safeDeleteKey = async (key) => {
    try {
        await SecureStore.deleteItemAsync(key);
    } catch (_) {
        // Ignora ausência de chave antiga
    }
};

const keyLocks = new Map();

const withKeyLock = (key, fn) => {
    const prev = keyLocks.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.then(
        () => {
            if (keyLocks.get(key) === tail) keyLocks.delete(key);
        },
        () => {
            if (keyLocks.get(key) === tail) keyLocks.delete(key);
        }
    );
    keyLocks.set(key, tail);
    return next;
};

// Storage único e seguro em chunks compartilhado por AuthContext, SyncWorker e SyncService
export const SecureStoreAdapter = {
    getItem: (key) =>
        withKeyLock(key, async () => {
            const metaRaw = await SecureStore.getItemAsync(`${key}${CHUNKS_META_SUFFIX}`);
            if (metaRaw) {
                const count = parseInt(metaRaw, 10);
                if (!Number.isInteger(count) || count <= 0) return null;

                const parts = await Promise.all(
                    Array.from({ length: count }, (_, i) =>
                        SecureStore.getItemAsync(`${key}${CHUNK_ITEM_PREFIX}${i}`)
                    )
                );
                if (parts.some((part) => part === null || part === undefined)) return null;
                return parts.join('');
            }

            // Compatibilidade retroativa com sessões salvas em chave única
            return SecureStore.getItemAsync(key);
        }),

    setItem: (key, value) =>
        withKeyLock(key, async () => {
            const strValue = typeof value === 'string' ? value : String(value ?? '');
            const prevMetaRaw = await SecureStore.getItemAsync(`${key}${CHUNKS_META_SUFFIX}`);
            const prevCount = prevMetaRaw ? parseInt(prevMetaRaw, 10) : 0;

            if (getUtf8ByteLength(strValue) <= SECURE_STORE_CHUNK_BYTES) {
                await SecureStore.setItemAsync(key, strValue);
                if (Number.isInteger(prevCount) && prevCount > 0) {
                    // Remove metadado de chunks antes dos chunks para leitura atômica
                    await safeDeleteKey(`${key}${CHUNKS_META_SUFFIX}`);
                    await Promise.all(
                        Array.from({ length: prevCount }, (_, i) =>
                            safeDeleteKey(`${key}${CHUNK_ITEM_PREFIX}${i}`)
                        )
                    );
                }
                return;
            }

            const chunks = splitIntoUtf8Chunks(strValue, SECURE_STORE_CHUNK_BYTES);
            await Promise.all(
                chunks.map((chunk, i) =>
                    SecureStore.setItemAsync(`${key}${CHUNK_ITEM_PREFIX}${i}`, chunk)
                )
            );
            await SecureStore.setItemAsync(`${key}${CHUNKS_META_SUFFIX}`, String(chunks.length));

            const cleanupTasks = [safeDeleteKey(key)];
            if (Number.isInteger(prevCount) && prevCount > chunks.length) {
                for (let i = chunks.length; i < prevCount; i++) {
                    cleanupTasks.push(safeDeleteKey(`${key}${CHUNK_ITEM_PREFIX}${i}`));
                }
            }
            await Promise.all(cleanupTasks);
        }),

    removeItem: (key) =>
        withKeyLock(key, async () => {
            const metaRaw = await SecureStore.getItemAsync(`${key}${CHUNKS_META_SUFFIX}`);
            const count = metaRaw ? parseInt(metaRaw, 10) : 0;

            await safeDeleteKey(`${key}${CHUNKS_META_SUFFIX}`);
            const tasks = [safeDeleteKey(key)];
            if (Number.isInteger(count) && count > 0) {
                for (let i = 0; i < count; i++) {
                    tasks.push(safeDeleteKey(`${key}${CHUNK_ITEM_PREFIX}${i}`));
                }
            }
            await Promise.all(tasks);
        }),
};

export { isSupabaseConfigured };

export const supabase = createClient(EFFECTIVE_SUPABASE_URL, EFFECTIVE_SUPABASE_ANON_KEY, {
    auth: {
        storage: SecureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
});

/**
 * Singleton Supabase Client Helper
 */
export const getSupabase = () => supabase;

/**
 * Testa se o servidor Supabase está acessível
 */
export const testConnection = async () => {
    if (!isSupabaseConfigured) {
        return false;
    }
    try {
        const { error } = await supabase.from('profiles').select('id').limit(1);
        if (error) throw error;
        return true;
    } catch (e) {
        if (__DEV__) console.log('[Supabase] Erro de Conexão:', e.message);
        return false;
    }
};

if (__DEV__) {
    console.log(`[SupabaseClient] Ambiente: ${APP_ENV} | Configurado: ${isSupabaseConfigured ? 'SIM' : 'NÃO'}`);
}
