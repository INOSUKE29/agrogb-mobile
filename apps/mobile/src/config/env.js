import Constants from 'expo-constants';

const VALID_ENVIRONMENTS = new Set(['development', 'staging', 'production']);

const extra = Constants?.expoConfig?.extra || {};

const resolveAppEnv = () => {
    const raw =
        process.env.EXPO_PUBLIC_APP_ENV ||
        extra.appEnv ||
        (typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production');
    const normalized = String(raw).trim().toLowerCase();
    return VALID_ENVIRONMENTS.has(normalized) ? normalized : 'development';
};

export const APP_ENV = resolveAppEnv();
export const IS_DEV_ENV = APP_ENV === 'development';
export const IS_STAGING_ENV = APP_ENV === 'staging';
export const IS_PROD_ENV = APP_ENV === 'production';

export const SUPABASE_URL = String(
    process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || ''
).trim();

export const SUPABASE_ANON_KEY = String(
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || ''
).trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const getMissingEnvVars = () => {
    const missing = [];
    if (!SUPABASE_URL) missing.push('EXPO_PUBLIC_SUPABASE_URL');
    if (!SUPABASE_ANON_KEY) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
    return missing;
};

if (!isSupabaseConfigured && process.env.NODE_ENV !== 'test') {
    console.error(
        `[AgroGB Env] Variáveis obrigatórias ausentes (${getMissingEnvVars().join(', ')}). ` +
        'Configure apps/mobile/.env (baseado em apps/mobile/.env.example) ou os secrets do CI.'
    );
}
