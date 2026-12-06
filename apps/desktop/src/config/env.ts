const VALID_ENVIRONMENTS = new Set(['development', 'staging', 'production'] as const);
export type AppEnv = 'development' | 'staging' | 'production';

const resolveAppEnv = (): AppEnv => {
    const raw =
        import.meta.env.VITE_APP_ENV ||
        (import.meta.env.DEV ? 'development' : 'production');
    const normalized = String(raw).trim().toLowerCase() as AppEnv;
    return VALID_ENVIRONMENTS.has(normalized) ? normalized : 'development';
};

export const APP_ENV: AppEnv = resolveAppEnv();
export const IS_DEV_ENV = APP_ENV === 'development';
export const IS_STAGING_ENV = APP_ENV === 'staging';
export const IS_PROD_ENV = APP_ENV === 'production';

export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const getMissingEnvVars = (): string[] => {
    const missing: string[] = [];
    if (!SUPABASE_URL) missing.push('VITE_SUPABASE_URL');
    if (!SUPABASE_ANON_KEY) missing.push('VITE_SUPABASE_ANON_KEY');
    return missing;
};

if (!isSupabaseConfigured && import.meta.env.MODE !== 'test') {
    console.error(
        `[AgroGB Desktop Env] Variáveis obrigatórias ausentes (${getMissingEnvVars().join(', ')}). ` +
            'Configure apps/desktop/.env (baseado em apps/desktop/.env.example) ou os secrets do CI.'
    );
}
