import { SecureStoreAdapter } from '../services/supabaseClient';

/**
 * Armazenamento seguro real baseado em expo-secure-store (via SecureStoreAdapter com suporte a chunks).
 * LGPD Art. 46: nunca armazena credenciais ou dados sensíveis em AsyncStorage (texto plano).
 */
export const save = async (key, value) => {
    await SecureStoreAdapter.setItem(key, JSON.stringify(value));
};

export const get = async (key) => {
    const data = await SecureStoreAdapter.getItem(key);
    return data ? JSON.parse(data) : null;
};

export const remove = async (key) => {
    await SecureStoreAdapter.removeItem(key);
};
