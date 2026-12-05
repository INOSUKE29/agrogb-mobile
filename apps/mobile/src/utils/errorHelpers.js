import { translateFriendlyError } from './formStandard';

/**
 * Traduz mensagens técnicas do Supabase/Auth/RLS para mensagens amigáveis ao usuário final.
 * Nunca exibe erros crus de banco ("new row violates row-level security policy...").
 * @param {string|Error} message Mensagem ou objeto de erro original
 * @returns {string} Mensagem amigável traduzida
 */
export function translateAuthError(message) {
    return translateFriendlyError(message);
}

export { translateFriendlyError };
