// cadastroBridge.js - Ponte de callback em memória para retorno do Cadastro Geral
// Evita passar funções não serializáveis em params do React Navigation.

const pendingCallbacks = new Map();
let nextId = 1;

export function registerCadastroCallback(callback) {
    if (typeof callback !== 'function') return null;
    const token = `cadastro_cb_${Date.now()}_${nextId++}`;
    pendingCallbacks.set(token, callback);
    return token;
}

export function consumeCadastroCallback(token, createdItem) {
    if (!token || !pendingCallbacks.has(token)) return false;
    const cb = pendingCallbacks.get(token);
    pendingCallbacks.delete(token);
    try {
        cb(createdItem);
        return true;
    } catch (err) {
        console.error('[cadastroBridge] Erro ao executar callback:', err?.message || err);
        return false;
    }
}

export function clearCadastroCallback(token) {
    if (!token) return;
    pendingCallbacks.delete(token);
}
