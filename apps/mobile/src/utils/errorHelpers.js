import { translateFriendlyError } from './formStandard';

/**
 * Traduz mensagens técnicas do Supabase/Auth/RLS para mensagens amigáveis ao usuário final.
 * Nunca exibe erros crus de banco ("new row violates row-level security policy...").
 * @param {string|Error} message Mensagem ou objeto de erro original
 * @returns {string} Mensagem amigável traduzida
 */
export function translateAuthError(message) {
    const raw =
        typeof message === 'string'
            ? message
            : message?.message || message?.error_description || message?.details || '';
    const normalized = String(raw).toLowerCase();

    if (
        normalized.includes('network request failed') ||
        normalized.includes('failed to fetch') ||
        normalized.includes('network error') ||
        normalized.includes('offline') ||
        normalized.includes('timeout')
    ) {
        return 'Não foi possível conectar ao servidor de autenticação. Verifique sua conexão com a internet e tente novamente. Nenhum cadastro foi salvo.';
    }

    return translateFriendlyError(message);
}

export { translateFriendlyError };
