import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { executeQuery } from '../database/database';
import { getSupabase } from './supabase';

/**
 * AuthService - Central de Controle de Autenticação e Sessão 🔐🛡️
 * Fornece métodos unificados para login, logout, verificação de sessão e
 * fluxo de redefinição de senhas com suporte local (SQLite) e remoto (Supabase).
 */
const PII_CACHE_KEYS = [
    'user_session',
    '@user_session',
    '@user_profile',
    'user_id',
    '@weather_cache',
    '@client_recommendations',
    '@client_user_name',
    'agrogb_remembered_email',
    'agrogb_recents_clients',
    'agrogb_favorites_clients',
    'agrogb_recents_products',
    'agrogb_favorites_products',
    'agrogb_recents_talhoes',
    'agrogb_favorites_talhoes',
    'agrogb_recents_crops',
    'agrogb_favorites_crops',
    'agrogb_recents_recipes',
    'agrogb_favorites_recipes',
    'agrogb_recents_suppliers',
    'agrogb_favorites_suppliers',
    'agrogb_recents_cost_centers',
    'agrogb_favorites_cost_centers',
];

const wipeLocalCaches = async () => {
    await AsyncStorage.removeItem('user_session').catch(() => {});
    if (typeof AsyncStorage.multiRemove === 'function') {
        await AsyncStorage.multiRemove(PII_CACHE_KEYS).catch(() => {});
    } else {
        await Promise.all(PII_CACHE_KEYS.map((k) => AsyncStorage.removeItem(k).catch(() => {})));
    }
};

export const AuthService = {
    /**
     * Verifica se existe uma sessão ativa
     */
    checkSession: async () => {
        try {
            const sessionJson =
                (await SecureStore.getItemAsync('user_session').catch(() => null)) ||
                (await AsyncStorage.getItem('user_session'));
            if (!sessionJson) return null;
            const session = JSON.parse(sessionJson);

            return {
                userId: session.id,
                email: session.email || null,
                usuario: session.usuario,
                nivel: session.nivel
            };
        } catch (error) {
            console.error('[AuthService] Erro ao checar sessão:', error?.message || 'erro interno');
            return null;
        }
    },

    /**
     * Encerra a sessão atual (Opção Nuclear: Destrói todos os caches e SQLite local)
     */
    logout: async () => {
        try {
            await wipeLocalCaches();
            await SecureStore.deleteItemAsync('user_session').catch(() => {});
            await SecureStore.deleteItemAsync('agrogb_biometric_credentials').catch(() => {});
            await SecureStore.deleteItemAsync('@user_session').catch(() => {});

            const { clearLocalDatabaseForLogout } = require('../database/database');
            if (typeof clearLocalDatabaseForLogout === 'function') {
                await clearLocalDatabaseForLogout().catch(() => {});
            }

            const supabase = getSupabase();
            if (supabase) {
                await supabase.auth.signOut();
            }
            return true;
        } catch (error) {
            console.error('[AuthService] Erro ao deslogar:', error?.message || 'erro interno');
            return false;
        }
    },

    /**
     * Registra um novo usuário no Supabase Auth e no Banco Local (persistindo aceite LGPD v1.0)
     */
    registerWithEmail: async (email, password, consentMeta = {}) => {
        try {
            const cleanedEmail = email.trim().toLowerCase();
            const supabase = getSupabase();

            if (!supabase) throw new Error("Supabase não configurado.");

            const nowIso = consentMeta.acceptedAt || new Date().toISOString();
            const docVersion = consentMeta.version || 'v1.1-2026-12-24';
            const cleanFullName = String(consentMeta.fullName || '').trim().toUpperCase();
            const roleIntent =
                consentMeta.roleIntent === 'AGRONOMO' ? 'AGRONOMO' : 'AGRICULTOR';
            const cleanCrea = String(consentMeta.crea || '').trim().toUpperCase();

            // 1. Cria a conta no Auth enviando timestamp e versão do consentimento LGPD para a Trigger handle_new_user()
            const { data, error } = await supabase.auth.signUp({
                email: cleanedEmail,
                password: password,
                options: {
                    data: {
                        role: 'PENDENTE',
                        ...(cleanFullName ? { nome_completo: cleanFullName, full_name: cleanFullName } : {}),
                        role_intent: roleIntent,
                        ...(cleanCrea ? { crea_informado: cleanCrea } : {}),
                        terms_accepted_at: nowIso,
                        terms_version: docVersion,
                        privacy_accepted_at: nowIso,
                        privacy_version: docVersion,
                    }
                }
            });

            if (error) throw error;

            // 2. Registra o usuário no SQLite local (Apenas operacional, sem senha)
            const { insertUsuario } = require('../database/database');
            
            await insertUsuario({
                uuid: data.user.id,
                usuario: cleanedEmail.split('@')[0],
                senha: null,
                nivel: 'USUARIO',
                role: 'PENDENTE',
                nome_completo: cleanFullName || 'NOVO USUÁRIO AGROGB',
                email: cleanedEmail,
                telefone: '',
                endereco: ''
            });

            return { success: true, user: data.user };
        } catch (error) {
            console.error('[AuthService] Erro ao registrar:', error?.message || 'erro interno');
            throw error;
        }
    },

    /**
     * Faz login via e-mail e salva a sessão localmente
     */
    loginWithEmail: async (identifier, password) => {
        try {
            const cleanedIdentifier = identifier.trim().toLowerCase();
            const supabase = getSupabase();

            if (!supabase) throw new Error("Supabase não configurado.");

            // Verifica se o identifier é um telefone (só números ou + e números)
            const isPhone = /^\+?[0-9]+$/.test(cleanedIdentifier);

            const credentials = isPhone
                ? { phone: cleanedIdentifier, password: password }
                : { email: cleanedIdentifier, password: password };

            const { data, error } = await supabase.auth.signInWithPassword(credentials);

            if (error) throw error;

            // Busca enxuta do perfil com timeout curto (4s) para nunca travar o login em rede rural
            let profileData = null;
            try {
                const profileQuery = supabase
                    .from('profiles')
                    .select('username, role, nome_completo, is_producer, is_agronomist, active_mode, crea_numero, crea_uf, especialidade, crea_status')
                    .eq('id', data.user.id)
                    .single();
                const timeoutPromise = new Promise((resolve) =>
                    setTimeout(() => resolve({ data: null, error: { message: 'PROFILE_TIMEOUT' } }), 4000)
                );
                const { data: fetchedProfile, error: profileError } = await Promise.race([
                    profileQuery,
                    timeoutPromise,
                ]);
                if (profileError) {
                    console.warn('[AuthService] Fallback para claims JWT ao buscar profile:', profileError.message || profileError);
                } else {
                    profileData = fetchedProfile;
                }
            } catch (profileErr) {
                console.warn('[AuthService] Erro ao buscar profile, usando claims JWT:', profileErr?.message || profileErr);
            }

            // Fail-Closed: prioriza exclusivamente fontes autoritativas (app_metadata.role -> profiles.role -> PENDENTE)
            const jwtRole = data.user.app_metadata?.role?.trim().toUpperCase();
            const profileRole = profileData?.role?.trim().toUpperCase();
            const rbacRole = jwtRole || profileRole || 'PENDENTE';
            const isProducer = Boolean(
                profileData?.is_producer ?? ['AGRICULTOR', 'PRODUTOR', 'CLIENTE'].includes(rbacRole)
            );
            const isAgronomist = Boolean(
                profileData?.is_agronomist ?? (rbacRole === 'AGRONOMO' || rbacRole === 'AGRÔNOMO')
            );
            const creaStatus = String(
                profileData?.crea_status || (isAgronomist ? 'VERIFIED' : 'PENDING')
            ).toUpperCase();
            const activeMode =
                profileData?.active_mode ||
                (isAgronomist && !isProducer ? 'AGRONOMO' : 'PRODUTOR');

            // Metadados não sensíveis para UI (tokens permanecem exclusivamente no SecureStore)
            const sessionObj = {
                id: data.user.id,
                email: data.user.email,
                usuario: profileData?.username || data.user.user_metadata?.username || cleanedIdentifier.split('@')[0],
                role: rbacRole,
                nome_completo: profileData?.nome_completo || data.user.user_metadata?.nome_completo || '',
                is_producer: isProducer,
                is_agronomist: isAgronomist,
                active_mode: activeMode,
                crea_status: creaStatus,
                crea_numero: profileData?.crea_numero ?? null,
                crea_uf: profileData?.crea_uf ?? null,
                especialidade: profileData?.especialidade ?? null,
            };

            return { success: true, session: sessionObj };
        } catch (error) {
            console.error('[AuthService] Erro ao logar:', error?.message || 'erro interno');
            throw error;
        }
    },

    /**
     * Mock de Login via Biometria para testes
     */
    loginWithBiometrics: async () => {
        // Biometria real deve ser implementada com LocalAuthentication.
        // Removido mock de usuário para respeitar a Regra 8.
        return { success: false, message: 'Autenticação biométrica não configurada.' };
    },

    /**
     * Solicita redefinição de senha por e-mail (mensagem neutra — evita enumeração de contas)
     */
    requestPasswordReset: async (email) => {
        try {
            const emailClean = (email || '').trim().toLowerCase();
            if (!emailClean || !emailClean.includes('@')) {
                return { success: false, message: 'Informe um e-mail válido.' };
            }

            const supabase = getSupabase();
            if (supabase) {
                await supabase.auth.resetPasswordForEmail(emailClean);
            }

            return {
                success: true,
                message: 'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.'
            };
        } catch (error) {
            console.error('[AuthService] Erro ao recuperar senha:', error?.message || 'erro interno');
            return {
                success: true,
                message: 'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.'
            };
        }
    },

    verifyResetToken: async (identifier, code) => {
        try {
            const cleanedCode = code ? code.trim() : '';
            const cleanedIdentifier = (identifier || '').trim().toLowerCase();
            if (cleanedCode.length !== 6) {
                throw new Error('Código de verificação inválido.');
            }
            const supabase = getSupabase();
            if (!supabase) {
                throw new Error('Serviço de autenticação indisponível. Conecte-se à internet.');
            }
            const { error } = await supabase.auth.verifyOtp({
                email: cleanedIdentifier,
                token: cleanedCode,
                type: 'recovery'
            });
            if (error) {
                throw new Error('Código de verificação inválido ou expirado.');
            }
            return { success: true, tokenId: cleanedIdentifier };
        } catch (error) {
            console.error('[AuthService] Erro ao verificar código:', error?.message || 'erro interno');
            throw error;
        }
    },

    resetPassword: async (tokenId, password) => {
        try {
            const passTrim = (password || '').trim();
            if (passTrim.length < 6) {
                throw new Error('A senha deve ter pelo menos 6 caracteres.');
            }
            const supabase = getSupabase();
            if (!supabase) {
                throw new Error('Serviço de autenticação indisponível. Conecte-se à internet.');
            }

            // 1. Atualizar no Supabase (sessão OTP recovery obrigatória)
            const { error } = await supabase.auth.updateUser({ password: passTrim });
            if (error) {
                throw new Error('Não foi possível atualizar a senha. Solicite um novo código.');
            }

            // 2. Garante que nenhuma senha permaneça no SQLite local
            await executeQuery('UPDATE usuarios SET senha = NULL WHERE (email = ? OR usuario = ?) AND is_deleted = 0', [tokenId, tokenId]);
            return { success: true, message: 'Senha redefinida com sucesso!' };
        } catch (error) {
            console.error('[AuthService] Erro ao atualizar senha:', error?.message || 'erro interno');
            throw error;
        }
    },

    /**
     * Exclui permanentemente a própria conta e mídias em nuvem (Art. 18 LGPD e Google Play Data Safety)
     */
    deleteOwnAccount: async (confirmationWord) => {
        const cleaned = String(confirmationWord || '').trim().toUpperCase();
        if (cleaned !== 'EXCLUIR') {
            throw new Error('Digite EXCLUIR para confirmar a remoção permanente da conta.');
        }

        const supabase = getSupabase();
        if (!supabase) {
            throw new Error('Conexão com o servidor indisponível. Conecte-se à internet para excluir a conta.');
        }

        const { error } = await supabase.rpc('delete_own_account', {
            p_confirmation: 'EXCLUIR',
        });

        if (error) {
            throw new Error(error.message || 'Não foi possível concluir a exclusão da conta no servidor.');
        }

        const { clearLocalDatabaseForLogout } = require('../database/database');
        if (typeof clearLocalDatabaseForLogout === 'function') {
            await clearLocalDatabaseForLogout().catch(() => {});
        }
        await wipeLocalCaches();
        await SecureStore.deleteItemAsync('user_session').catch(() => {});
        await SecureStore.deleteItemAsync('agrogb_biometric_credentials').catch(() => {});
        await SecureStore.deleteItemAsync('@user_session').catch(() => {});
        await supabase.auth.signOut().catch(() => {});

        return { deleted: true };
    }
};
