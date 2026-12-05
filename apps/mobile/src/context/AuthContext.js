import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../services/authService';
import { getSupabase } from '../services/supabase';
import { SecureStoreAdapter } from '../services/supabaseClient';

const AuthContext = createContext({});

// Remove tokens sensíveis antes de persistir metadados não sensíveis de UI no AsyncStorage
const sanitizeForUiCache = (data) => {
    if (!data || typeof data !== 'object') return null;
    const {
        token: _token,
        access_token: _accessToken,
        refresh_token: _refreshToken,
        ...safeUiMetadata
    } = data;
    return safeUiMetadata;
};

// Fail-Closed: nunca assume 'AGRICULTOR' quando o usuário é nulo ou sem papel definido
const resolveUserRole = (currentUser) => {
    if (!currentUser) return null;
    const rawRole = currentUser.role || currentUser.nivel;
    if (!rawRole || typeof rawRole !== 'string') return 'PENDENTE';
    const upper = rawRole.toUpperCase().trim();
    if (!upper) return 'PENDENTE';
    if (upper === 'ADM' || upper === 'ADMINISTRADOR') return 'ADMIN';
    if (upper === 'AGRÔNOMO') return 'AGRONOMO';
    return upper;
};

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadSession();
    }, []);

    const loadSession = async () => {
        try {
            const supabase = getSupabase();
            if (!supabase) throw new Error('Supabase indisponível');

            let session = null;
            let isOffline = false;

            // 1. Tenta recuperar a sessão via SDK do Supabase
            const { data: { session: sbSession } } = await supabase.auth.getSession();

            if (sbSession) {
                session = sbSession;
            } else {
                // 2. FALLBACK DE TTL OFFLINE (JUSTIFICATIVA TÉCNICA)
                // O SDK do Supabase retorna `session: null` quando o access_token está expirado
                // e não há internet para rodar o refresh_token.
                // Lemos via SecureStoreAdapter (suporte a chunks > 1800B) para validar `expires_at`.
                isOffline = true;
                const SUPABASE_STORAGE_KEY = 'sb-uklygrvibmiknwarzqap-auth-token';
                const rawSession = await SecureStoreAdapter.getItem(SUPABASE_STORAGE_KEY);

                if (rawSession) {
                    try {
                        const parsedRaw = JSON.parse(rawSession);
                        if (parsedRaw && parsedRaw.user) {
                            session = parsedRaw;
                        }
                    } catch (e) {
                        console.log('Falha ao fazer parse da sessão armazenada.');
                    }
                }
            }

            if (session && session.user) {
                // 3. Verifica TTL Offline (Fail-Closed: exige expires_at numérico válido, sem bypass)
                const jwtRole = (
                    session.user.app_metadata?.role ||
                    session.user.user_metadata?.role ||
                    'PENDENTE'
                ).toString().toUpperCase().trim() || 'PENDENTE';

                if (isOffline) {
                    const expiresAt = Number(session.expires_at);
                    if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
                        console.warn('[AGROGB BOOT] Sessão offline sem expires_at válido. Bloqueando.');
                        await logout();
                        setLoading(false);
                        return;
                    }

                    const now = Math.floor(Date.now() / 1000);
                    const timeSinceRefresh = now - expiresAt;

                    let maxOfflineSeconds = 0; // ADMIN / PENDENTE / desconhecidos: 0 horas
                    if (jwtRole === 'CLIENTE' || jwtRole === 'AGRICULTOR' || jwtRole === 'PRODUTOR') {
                        maxOfflineSeconds = 7 * 24 * 60 * 60; // 7 dias
                    } else if (jwtRole === 'AGRONOMO' || jwtRole === 'PENDENTE_AGRONOMO') {
                        maxOfflineSeconds = 48 * 60 * 60; // 48 horas
                    }

                    if (timeSinceRefresh > maxOfflineSeconds) {
                        console.warn(`[AGROGB BOOT] Sessão excedeu o TTL offline para a role ${jwtRole}. Bloqueando.`);
                        await logout();
                        setLoading(false);
                        return;
                    }
                }

                // 4. Monta metadados não sensíveis para UI (tokens permanecem apenas no SecureStore)
                const email = session.user.email || '';
                const validatedSession = {
                    id: session.user.id,
                    email,
                    usuario: session.user.user_metadata?.username || (email ? email.split('@')[0] : 'usuario'),
                    nome: session.user.user_metadata?.nome_completo || 'Usuário AgroGB',
                    role: jwtRole
                };

                await AsyncStorage.setItem('user_session', JSON.stringify(sanitizeForUiCache(validatedSession)));
                setUser(validatedSession);
                console.log(`[AGROGB BOOT] Sessão de ${jwtRole} validada.`);
            } else {
                console.warn('[AGROGB BOOT] Nenhuma sessão válida. Limpando...');
                await logout();
            }
        } catch (e) {
            console.error('Erro ao processar sessão AuthContext', e);
        } finally {
            setLoading(false);
        }
    };

    const login = async (userData) => {
        const safeUser = sanitizeForUiCache(userData);
        setUser(safeUser);
        if (safeUser) {
            await AsyncStorage.setItem('user_session', JSON.stringify(safeUser));
        }
    };

    const logout = async () => {
        try {
            setUser(null);
            await AuthService.logout();
        } catch (e) { console.error(e); }
    };

    const role = resolveUserRole(user);

    return (
        <AuthContext.Provider value={{ user, login, logout, loading, role, loadSession }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
