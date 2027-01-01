import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../services/authService';
import { getSupabase } from '../services/supabase';
import { SecureStoreAdapter } from '../services/supabaseClient';
import { BiometricService } from '../services/BiometricService';
import { NotificationService } from '../services/notificationService';
import { clearLocalDatabaseForLogout, executeQuery } from '../database/database';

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

const ACTIVE_CREA_STATUSES = ['SELF_DECLARED', 'VERIFIED'];

export const isActiveAgronomistCreaStatus = (creaStatus) =>
    ACTIVE_CREA_STATUSES.includes(String(creaStatus || '').toUpperCase().trim());

// Alinha a role ativa com o active_mode persistido quando a conta possui perfil duplo ativo (SELF_DECLARED ou VERIFIED, exceto ADMIN)
export const resolveEffectiveDualProfileRole = (baseRole, flags = {}) => {
    const normalizedBase = normalizeAuthRole(baseRole);
    if (normalizedBase === 'ADMIN') return 'ADMIN';
    const hasVerifiedDual = Boolean(
        flags.is_producer &&
        flags.is_agronomist &&
        isActiveAgronomistCreaStatus(flags.crea_status)
    );
    if (!hasVerifiedDual) return normalizedBase;
    const mode = String(flags.active_mode || '').toUpperCase().trim();
    if (mode === 'AGRONOMO') return 'AGRONOMO';
    if (mode === 'PRODUTOR') return 'AGRICULTOR';
    return normalizedBase;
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
    const [isOfflineFallbackSession, setIsOfflineFallbackSession] = useState(false);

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
            if (typeof clearLocalDatabaseForLogout === 'function') {
                await clearLocalDatabaseForLogout().catch(() => {});
            }
            await AuthService.logout();
        } catch (e) {
            console.error('[AuthContext] Erro no logout:', e?.message || 'erro interno');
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
                    if (!isOffline) {
                        try {
                            const profileQuery = supabase
                                .from('profiles')
                                .select('username, role, nome_completo, is_producer, is_agronomist, active_mode, crea_numero, crea_uf, especialidade, crea_status')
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
                    const isProducer = Boolean(
                        profileData?.is_producer ??
                        cachedUser?.is_producer ??
                        (normalizedRole === 'AGRICULTOR')
                    );
                    const isAgronomist = Boolean(
                        profileData?.is_agronomist ??
                        cachedUser?.is_agronomist ??
                        (normalizedRole === 'AGRONOMO')
                    );
                    const creaStatus =
                        profileData?.crea_status ||
                        cachedUser?.crea_status ||
                        (normalizedRole === 'AGRONOMO' ? 'SELF_DECLARED' : 'PENDING');
                    const resolvedActiveMode =
                        profileData?.active_mode ||
                        cachedUser?.active_mode ||
                        (isAgronomist && !isProducer ? 'AGRONOMO' : 'PRODUTOR');

                    const effectiveRole = resolveEffectiveDualProfileRole(normalizedRole, {
                        is_producer: isProducer,
                        is_agronomist: isAgronomist,
                        crea_status: creaStatus,
                        active_mode: resolvedActiveMode,
                    });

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
                        role: effectiveRole,
                        is_producer: isProducer,
                        is_agronomist: isAgronomist,
                        active_mode: resolvedActiveMode,
                        crea_status: creaStatus,
                        crea_numero: profileData?.crea_numero ?? cachedUser?.crea_numero ?? null,
                        crea_uf: profileData?.crea_uf ?? cachedUser?.crea_uf ?? null,
                        especialidade: profileData?.especialidade ?? cachedUser?.especialidade ?? null,
                    };

                    await AsyncStorage.setItem(
                        USER_SESSION_STORAGE_KEY,
                        JSON.stringify(sanitizeForUiCache(validatedSession))
                    );
                    userRef.current = validatedSession;
                    setUser(validatedSession);
                    setIsOfflineFallbackSession(isOffline);

                    if (!isOffline && session.user.id) {
                        NotificationService.registerExpoPushToken(session.user.id).catch(() => {});
                    }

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
        let safeUser = null;
        if (sanitized) {
            const baseRole = normalizeAuthRole(sanitized.role || sanitized.nivel);
            const isProducer = Boolean(
                sanitized.is_producer ?? (baseRole === 'AGRICULTOR')
            );
            const isAgronomist = Boolean(
                sanitized.is_agronomist ?? (baseRole === 'AGRONOMO')
            );
            const creaStatus = String(
                sanitized.crea_status || (isAgronomist ? 'SELF_DECLARED' : 'PENDING')
            ).toUpperCase();
            const activeMode =
                sanitized.active_mode ||
                (isAgronomist && !isProducer ? 'AGRONOMO' : 'PRODUTOR');
            const effectiveRole = resolveEffectiveDualProfileRole(baseRole, {
                is_producer: isProducer,
                is_agronomist: isAgronomist,
                crea_status: creaStatus,
                active_mode: activeMode,
            });
            safeUser = {
                ...sanitized,
                role: effectiveRole,
                is_producer: isProducer,
                is_agronomist: isAgronomist,
                active_mode: activeMode,
                crea_status: creaStatus,
            };
        }

        // Troca de conta: limpa cache, biometria e SQLite local da conta anterior
        if (userRef.current?.id && safeUser?.id && userRef.current.id !== safeUser.id) {
            await AsyncStorage.removeItem(USER_SESSION_STORAGE_KEY).catch(() => {});
            await BiometricService.clearBiometricData().catch(() => {});
            if (typeof clearLocalDatabaseForLogout === 'function') {
                await clearLocalDatabaseForLogout().catch(() => {});
            }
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

    // Fatia 2: Alternância segura entre Modo Agricultor (PRODUTOR) e Modo Agrônomo (AGRONOMO)
    const switchMode = useCallback(async (nextMode) => {
        const current = userRef.current;
        const normalizedTarget = String(nextMode || '').toUpperCase().trim();
        if (!current?.id || !['PRODUTOR', 'AGRONOMO'].includes(normalizedTarget)) {
            throw new Error('Modo inválido para alternância.');
        }
        if (normalizedTarget === 'AGRONOMO' && !(current.is_agronomist && isActiveAgronomistCreaStatus(current.crea_status))) {
            throw new Error('O Modo Agrônomo exige registro CREA autodeclarado ou conferido.');
        }
        if (normalizedTarget === 'PRODUTOR' && !current.is_producer) {
            throw new Error('O Modo Agricultor exige perfil produtor ativo.');
        }

        // Bloqueia troca de modo se houver alterações pendentes de envio no SQLite local
        try {
            if (typeof executeQuery === 'function') {
                const pendingRes = await executeQuery(
                    "SELECT COUNT(*) as total FROM sync_outbox WHERE status IN ('PENDENTE', 'PENDING')"
                );
                const pendingCount = Number(pendingRes?.rows?.item?.(0)?.total || 0);
                if (pendingCount > 0) {
                    throw new Error('Existem alterações pendentes de sincronização. Sincronize antes de alternar de modo.');
                }
            }
        } catch (outboxErr) {
            if (String(outboxErr?.message || '').includes('alterações pendentes')) {
                throw outboxErr;
            }
        }

        const supabase = getSupabase();
        if (supabase) {
            const { error } = await supabase
                .from('profiles')
                .update({ active_mode: normalizedTarget })
                .eq('id', current.id);
            if (error) {
                throw new Error(error.message || 'Falha ao alternar modo no servidor.');
            }
        }

        // Isolamento SQLite entre modos: limpa cache local do modo anterior antes de assumir o novo
        if (typeof clearLocalDatabaseForLogout === 'function') {
            await clearLocalDatabaseForLogout().catch(() => {});
        }
        try {
            if (typeof executeQuery === 'function') {
                await executeQuery(
                    'UPDATE usuarios SET active_mode = ? WHERE uuid = ? OR id = ?',
                    [normalizedTarget, current.id, current.id]
                );
            }
        } catch {
            // Tabela local pode ainda não existir em testes/dispositivo novo
        }

        const updatedUser = {
            ...current,
            active_mode: normalizedTarget,
            role: normalizedTarget === 'AGRONOMO' ? 'AGRONOMO' : 'AGRICULTOR',
        };
        userRef.current = updatedUser;
        setUser(updatedUser);
        await AsyncStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(sanitizeForUiCache(updatedUser)));

        // Dispara ressync em background sob o novo active_mode (RLS no Supabase isola os dados)
        try {
            const SyncServiceMod = require('../services/SyncService');
            const svc = SyncServiceMod?.default || SyncServiceMod?.SyncService;
            if (typeof svc?.performSync === 'function') {
                Promise.resolve(svc.performSync({ reason: 'mode_switch' })).catch(() => {});
            }
        } catch {
            // Opcional fora de runtime
        }
        return updatedUser;
    }, []);

    // Fatia 2: Ativação do segundo perfil (Agricultor ou solicitação de Agrônomo com CREA)
    const activateSecondProfile = useCallback(async (payload = {}) => {
        const current = userRef.current;
        if (!current?.id) throw new Error('Sessão inválida.');

        const targetProfile = String(payload.targetProfile || '').toUpperCase().trim();
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase indisponível.');

        if (targetProfile === 'PRODUTOR') {
            const updateBody = {
                is_producer: true,
                propriedade_nome: String(payload.propriedade_nome || '').trim() || null,
                cidade: String(payload.cidade || '').trim() || null,
                uf: String(payload.uf || '').trim().toUpperCase() || null,
            };
            const { error } = await supabase.from('profiles').update(updateBody).eq('id', current.id);
            if (error) throw new Error(error.message || 'Erro ao ativar perfil Agricultor.');

            const updatedUser = { ...current, is_producer: true };
            userRef.current = updatedUser;
            setUser(updatedUser);
            await AsyncStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(sanitizeForUiCache(updatedUser)));
            return { activated: true, pendingReview: false };
        }

        if (targetProfile === 'AGRONOMO') {
            const creaNumero = String(payload.crea_numero || '').trim();
            const creaUf = String(payload.crea_uf || '').trim().toUpperCase();
            const especialidade = String(payload.especialidade || '').trim();

            if (creaNumero.length < 4) {
                throw new Error('Informe um número de CREA válido (mínimo 4 caracteres).');
            }
            if (!/^[A-Z]{2}$/.test(creaUf)) {
                throw new Error('Informe a UF do CREA com 2 letras (ex.: SP, MG, PR).');
            }

            const nowIso = new Date().toISOString();
            const { error } = await supabase
                .from('profiles')
                .update({
                    is_agronomist: true,
                    crea_numero: creaNumero,
                    crea_uf: creaUf,
                    especialidade: especialidade || null,
                    crea_status: 'SELF_DECLARED',
                    crea_termo_aceito_em: nowIso,
                    crea_termo_versao: 'v1.0-2026-12-20',
                })
                .eq('id', current.id);
            if (error) throw new Error(error.message || 'Erro ao ativar perfil Agrônomo.');

            const updatedUser = {
                ...current,
                is_agronomist: true,
                crea_numero: creaNumero,
                crea_uf: creaUf,
                especialidade: especialidade || null,
                crea_status: 'SELF_DECLARED',
            };
            userRef.current = updatedUser;
            setUser(updatedUser);
            await AsyncStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(sanitizeForUiCache(updatedUser)));
            return { activated: true, pendingReview: false };
        }

        throw new Error('Perfil alvo não suportado.');
    }, []);

    // Fatia 2: Marcação explícita de atendimento à própria fazenda (link_type = 'SELF')
    const linkOwnFarmAsSelf = useCallback(async () => {
        const current = userRef.current;
        if (!current?.id || !(current.is_producer && current.is_agronomist && isActiveAgronomistCreaStatus(current.crea_status))) {
            throw new Error('Requer perfil duplo (Agricultor + Agrônomo ativo) para vincular a própria fazenda.');
        }
        const supabase = getSupabase();
        if (!supabase) throw new Error('Supabase indisponível.');

        const { error } = await supabase
            .from('agronomist_client_links')
            .upsert(
                {
                    agronomist_id: current.id,
                    client_id: current.id,
                    status: 'ACTIVE',
                    link_type: 'SELF',
                },
                { onConflict: 'agronomist_id,client_id' }
            );
        if (error) throw new Error(error.message || 'Não foi possível vincular a própria fazenda.');
        return { linked: true, linkType: 'SELF' };
    }, []);

    const role = resolveUserRole(user);
    const activeMode = user?.active_mode || (role === 'AGRONOMO' ? 'AGRONOMO' : 'PRODUTOR');
    const canSwitchMode = Boolean(
        user?.is_producer && user?.is_agronomist && isActiveAgronomistCreaStatus(user?.crea_status)
    );

    return (
        <AuthContext.Provider
            value={{
                user,
                login,
                logout,
                loading,
                role,
                activeMode,
                canSwitchMode,
                switchMode,
                activateSecondProfile,
                linkOwnFarmAsSelf,
                loadSession,
                isBiometricLocked,
                isOfflineFallbackSession,
                unlockWithBiometrics,
                lockWithBiometrics,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
