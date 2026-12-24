import AsyncStorage from '@react-native-async-storage/async-storage';
import { executeQuery } from '../database/database';
import { getSupabase } from './supabase';

/**
 * AuthService - Central de Controle de Autenticação e Sessão 🔐🛡️
 * Fornece métodos unificados para login, logout, verificação de sessão e
 * fluxo de redefinição de senhas com suporte local (SQLite) e remoto (Supabase).
 */
export const AuthService = {
    /**
     * Verifica se existe uma sessão ativa
     */
    checkSession: async () => {
        try {
            const sessionJson = await AsyncStorage.getItem('user_session');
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
     * Encerra a sessão atual
     */
    logout: async () => {
        try {
            await AsyncStorage.multiRemove([
                'user_session',
                '@user_session',
                '@user_profile',
                'user_id',
                '@weather_cache',
                '@client_recommendations',
                '@client_user_name',
                'agrogb_remembered_email',
            ]);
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
     * Solicita redefinição de senha por e-mail (resposta neutra — evita enumeração de contas)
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

    /**
     * Valida o token/código de recuperação exclusivamente no servidor (sem bypass local)
     */
    verifyResetToken: async (identifier, code) => {
        try {
            const cleanedCode = (code || '').trim();
            const cleanedIdentifier = (identifier || '').trim().toLowerCase();
            if (!cleanedCode || cleanedCode.length !== 6) {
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

    /**
     * Redefine a senha de acesso apenas no provedor seguro (nunca grava senha em texto plano no SQLite)
     */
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
            const { error } = await supabase.auth.updateUser({ password: passTrim });
            if (error) {
                throw new Error('Não foi possível redefinir a senha. Solicite um novo código.');
            }
            await executeQuery('UPDATE usuarios SET senha = NULL WHERE (email = ? OR usuario = ?) AND is_deleted = 0', [tokenId, tokenId]);
            return { success: true, message: 'Senha redefinida com sucesso!' };
        } catch (error) {
            console.error('[AuthService] Erro ao atualizar senha:', error?.message || 'erro interno');
            throw error;
        }
    }
};
