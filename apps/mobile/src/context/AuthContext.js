import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../services/authService';
import { getSupabase } from '../services/supabase';
import { SecureStoreAdapter } from '../services/supabaseClient';
import { BiometricService } from '../services/BiometricService';

const AuthContext = createContext({});
const USER_SESSION_STORAGE_KEY = 'user_session';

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

// Unificação canônica de roles (Fail-Closed: nunca assume 'AGRICULTOR' quando ausente)
export const normalizeAuthRole = (rawRole) => {
    if (!rawRole || typeof rawRole !== 'string') return 'PENDENTE';
    const upper = rawRole.toUpperCase().trim();
    if (!upper) return 'PENDENTE';
    if (upper === 'ADM' || upper === 'ADMINISTRADOR') return 'ADMIN';
    if (upper === 'AGRÔNOMO' || upper === 'AGRONOMO') return 'AGRONOMO';
    if (upper === 'CLIENTE' || upper === 'PRODUTOR' || upper === 'AGRICULTOR') return 'AGRICULTOR';
    return upper;
};

const resolveUserRole = (currentUser) => {
    if (!currentUser) return null;
    return normalizeAuthRole(currentUser.role || currentUser.nivel);
};

// Deriva dinamicamente a storageKey do Supabase sem hardcode de project ref
export const resolveSupabaseStorageKey = (supabase) => {
    if (supabase?.auth?.storageKey && typeof supabase.auth.storageKey === 'string') {
        return supabase.auth.storageKey;
    }
    const url = supabase?.supabaseUrl || process.env.EXPO_PUBLIC_SUPABASE_URL || '';
    const match = String(url).match(/^https?:\/\/([^./]+)\./i);
    if (match && match[1]) {
        return `sb-${match[1]}-auth-token`;
    }
    return null;
};

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isBiometricLocked, setIsBiometricLocked] = useState(false);

    const userRef = useRef(null);
    const loadSessionPromiseRef = useRef(null);
    const appStateRef = useRef(AppState.currentState || 'active');

    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const logout = useCallback(async () => {
        try {
            userRef.current = null;
            setUser(null);
            setIsBiometricLocked(false);
            await AsyncStorage.removeItem(USER_SESSION_STORAGE_KEY).catch(() => {});
            await BiometricService.clearBiometricData().catch(() => {});
            await AuthService.logout();
        } catch (e) {
            console.error(e);
        }
    }, []);

    const loadSession = useCallback(async (options = {}) => {
        // Mutex / deduplicação: evita corridas entre boot, AppState e chamadas manuais
        if (loadSessionPromiseRef.current) {
            return loadSessionPromiseRef.current;
        }

        const { silent = false, checkBiometric = true } = options;

        const run = (async () => {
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
                    const storageKey = resolveSupabaseStorageKey(supabase);
                    const rawSession = storageKey
                        ? await SecureStoreAdapter.getItem(storageKey)
                        : null;

                    if (rawSession) {
                        try {
                            const parsedRaw = JSON.parse(rawSession);
                            if (parsedRaw && parsedRaw.user) {
                                session = parsedRaw;
                            }
                        } catch {
                            console.log('Falha ao fazer parse da sessão armazenada.');
                        }
                    }
                }

                if (session && session.user) {
                    // 3. Resolve a role autoritativa: JWT -> tabela profiles (online) -> cache local do mesmo usuário -> PENDENTE (Fail-Closed)
                    const jwtRole =
                        session.user.app_metadata?.role ||
                        session.user.user_metadata?.role ||
                        null;

                    let profileData = null;
                    let cachedUser = null;

                    try {
                        const rawCached = await AsyncStorage.getItem(USER_SESSION_STORAGE_KEY);
                        if (rawCached) {
                            const parsedCached = JSON.parse(rawCached);
                            if (parsedCached && parsedCached.id === session.user.id) {
                                cachedUser = parsedCached;
                            }
                        }
                    } catch (_) {
                        cachedUser = null;
                    }

                    const normalizedJwtRole = normalizeAuthRole(jwtRole);
                    if ((!jwtRole || normalizedJwtRole === 'PENDENTE') && !isOffline) {
                        try {
                            const profileQuery = supabase
                                .from('profiles')
                                .select('username, role, nome_completo')
                                .eq('id', session.user.id)
                                .single();
                            const timeoutPromise = new Promise((resolve) =>
                                setTimeout(() => resolve({ data: null, error: { message: 'PROFILE_TIMEOUT' } }), 4000)
                            );
                            const { data: fetchedProfile, error: profileError } = await Promise.race([
                                profileQuery,
                                timeoutPromise,
                            ]);
                            if (!profileError && fetchedProfile) {
                                profileData = fetchedProfile;
                            }
                        } catch (profileErr) {
                            console.warn('[AGROGB BOOT] Falha ao consultar profile no boot:', profileErr?.message || profileErr);
                        }
                    }

                    const resolvedRawRole =
                        (normalizedJwtRole !== 'PENDENTE' ? jwtRole : null) ||
                        profileData?.role ||
                        (cachedUser?.role && normalizeAuthRole(cachedUser.role) !== 'PENDENTE' ? cachedUser.role : null) ||
                        'PENDENTE';
                    const normalizedRole = normalizeAuthRole(resolvedRawRole);

                    if (isOffline) {
                        const expiresAt = Number(session.expires_at);
                        if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
                            console.warn('[AGROGB BOOT] Sessão offline sem expires_at válido. Bloqueando.');
                            await logout();
                            return;
                        }

                        const now = Math.floor(Date.now() / 1000);
                        const timeSinceRefresh = now - expiresAt;

                        let maxOfflineSeconds = 0; // ADMIN / PENDENTE / desconhecidos: 0 horas
                        if (normalizedRole === 'AGRICULTOR') {
                            maxOfflineSeconds = 7 * 24 * 60 * 60; // 7 dias
                        } else if (normalizedRole === 'AGRONOMO' || normalizedRole === 'PENDENTE_AGRONOMO') {
                            maxOfflineSeconds = 48 * 60 * 60; // 48 horas
                        }

                        if (timeSinceRefresh > maxOfflineSeconds) {
                            console.warn(
                                `[AGROGB BOOT] Sessão excedeu o TTL offline para a role ${normalizedRole}. Bloqueando.`
                            );
                            await logout();
                            return;
                        }
                    }

                    // 4. Monta metadados não sensíveis para UI (tokens permanecem apenas no SecureStore)
                    const email = session.user.email || cachedUser?.email || '';
                    const validatedSession = {
                        id: session.user.id,
                        email,
                        usuario:
                            profileData?.username ||
                            session.user.user_metadata?.username ||
                            cachedUser?.usuario ||
                            (email ? email.split('@')[0] : 'usuario'),
                        nome:
                            profileData?.nome_completo ||
                            session.user.user_metadata?.nome_completo ||
                            cachedUser?.nome ||
                            cachedUser?.nome_completo ||
                            'Usuário AgroGB',
                        nome_completo:
                            profileData?.nome_completo ||
                            session.user.user_metadata?.nome_completo ||
                            cachedUser?.nome_completo ||
                            cachedUser?.nome ||
                            'Usuário AgroGB',
                        role: normalizedRole,
                    };

                    await AsyncStorage.setItem(
                        USER_SESSION_STORAGE_KEY,
                        JSON.stringify(sanitizeForUiCache(validatedSession))
                    );
                    userRef.current = validatedSession;
                    setUser(validatedSession);

                    if (checkBiometric) {
                        const bioEnabled = await BiometricService.isBiometricEnabled();
                        if (bioEnabled) {
                            setIsBiometricLocked(true);
                        }
                    }

                    console.log(`[AGROGB BOOT] Sessão de ${normalizedRole} validada.`);
                } else {
                    console.warn('[AGROGB BOOT] Nenhuma sessão válida. Limpando...');
                    await logout();
                }
            } catch (e) {
                console.error('Erro ao processar sessão AuthContext', e);
            } finally {
                loadSessionPromiseRef.current = null;
                if (!silent) {
                    setLoading(false);
                }
            }
        })();

        loadSessionPromiseRef.current = run;
        return run;
    }, [logout]);

    useEffect(() => {
        loadSession({ silent: false, checkBiometric: true });
    }, [loadSession]);

    // Revalida sessão/TTL e bloqueio biométrico quando o aplicativo volta do segundo plano
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (nextState) => {
            const prevState = appStateRef.current;
            appStateRef.current = nextState;

            if (
                (prevState === 'background' || prevState === 'inactive') &&
                nextState === 'active' &&
                userRef.current
            ) {
                loadSession({ silent: true, checkBiometric: true });
            }
        });

        return () => {
            subscription?.remove?.();
        };
    }, [loadSession]);

    const login = useCallback(async (userData) => {
        const sanitized = sanitizeForUiCache(userData);
        const safeUser = sanitized
            ? {
                  ...sanitized,
                  role: normalizeAuthRole(sanitized.role || sanitized.nivel),
              }
            : null;

        // Troca de conta: limpa cache e biometria da conta anterior
        if (userRef.current?.id && safeUser?.id && userRef.current.id !== safeUser.id) {
            await AsyncStorage.removeItem(USER_SESSION_STORAGE_KEY).catch(() => {});
            await BiometricService.clearBiometricData().catch(() => {});
        }

        userRef.current = safeUser;
        setUser(safeUser);
        setIsBiometricLocked(false);

        if (safeUser) {
            await AsyncStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(safeUser));
        } else {
            await AsyncStorage.removeItem(USER_SESSION_STORAGE_KEY).catch(() => {});
        }
    }, []);

    const unlockWithBiometrics = useCallback(async () => {
        const result = await BiometricService.authenticate({
            promptMessage: 'Confirme sua biometria para acessar o AgroGB',
        });
        if (result?.success) {
            setIsBiometricLocked(false);
        }
        return result;
    }, []);

    const lockWithBiometrics = useCallback(() => {
        if (userRef.current) {
            setIsBiometricLocked(true);
        }
    }, []);

    const role = resolveUserRole(user);

    return (
        <AuthContext.Provider
            value={{
                user,
                login,
                logout,
                loading,
                role,
                loadSession,
                isBiometricLocked,
                unlockWithBiometrics,
                lockWithBiometrics,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
