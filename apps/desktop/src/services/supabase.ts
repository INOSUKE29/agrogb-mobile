import { createClient } from '@supabase/supabase-js';
import {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    isSupabaseConfigured,
} from '../config/env';

// Placeholders inofensivos usados apenas para impedir crash síncrono de importação
// quando o módulo é carregado em testes sem arquivo .env
const EFFECTIVE_SUPABASE_URL = SUPABASE_URL || 'https://missing-env.supabase.invalid';
const EFFECTIVE_SUPABASE_ANON_KEY = SUPABASE_ANON_KEY || 'missing-anon-key';

export { isSupabaseConfigured };

export const supabase = createClient(EFFECTIVE_SUPABASE_URL, EFFECTIVE_SUPABASE_ANON_KEY, {
    auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
});

