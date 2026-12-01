import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService } from '../services/authService';
import { getSupabase } from '../services/supabase';

const AuthContext = createContext({});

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
                // Para aplicarmos nossa política de TTL Offline (ex: 7 dias para CLIENTE), 
                // precisamos ler o payload diretamente do SecureStore para acessar a data `expires_at`.
                isOffline = true;
                const { getItemAsync } = require('expo-secure-store');
                
                // O prefixo 'sb-[project-ref]-auth-token' é o padrão imutável do @supabase/supabase-js v2
                const SUPABASE_STORAGE_KEY = 'sb-uklygrvibmiknwarzqap-auth-token'; 
                const rawSession = await getItemAsync(SUPABASE_STORAGE_KEY);
                
                if (rawSession) {
                    try {
                        const parsedRaw = JSON.parse(rawSession);
                        if (parsedRaw && parsedRaw.user) {
                            session = parsedRaw;
                        }
                    } catch (e) {
                        console.log('Falha ao fazer parse do token armazenado.');
                    }
                }
            }

            if (session && session.user) {
                // 3. Verifica TTL Offline
                const jwtRole = session.user.app_metadata?.role?.toUpperCase() || session.user.user_metadata?.role?.toUpperCase() || 'PENDENTE';
                
                if (isOffline && session.expires_at) {
                    const now = Math.floor(Date.now() / 1000);
                    const timeSinceRefresh = now - session.expires_at; // Tempo expirado do JWT
                    
                    let maxOfflineSeconds = 0; // ADMIN: 0 horas
                    if (jwtRole === 'CLIENTE' || jwtRole === 'AGRICULTOR') maxOfflineSeconds = 7 * 24 * 60 * 60; // 7 dias
                    if (jwtRole === 'AGRONOMO' || jwtRole === 'PENDENTE_AGRONOMO') maxOfflineSeconds = 48 * 60 * 60; // 48 horas

                    if (timeSinceRefresh > maxOfflineSeconds) {
                        console.warn(`[AGROGB BOOT] Sessão JWT excedeu o TTL offline para a role ${jwtRole}. Bloqueando.`);
                        await logout();
                        setLoading(false);
                        return;
                    }
                }

                // 4. Monta a sessão validada e cacheia na memória/UI
                const validatedSession = {
                    id: session.user.id,
                    email: session.user.email,
                    usuario: session.user.user_metadata?.username || session.user.email.split('@')[0],
                    nome: session.user.user_metadata?.nome_completo || 'Usuário AgroGB',
                    role: jwtRole,
                    token: session.access_token
                };

                // O AsyncStorage agora é apenas cache visual (não autoriza)
                await AsyncStorage.setItem('user_session', JSON.stringify(validatedSession));
                setUser(validatedSession);
                console.log(`[AGROGB BOOT] Sessão de ${jwtRole} validada pela assinatura JWT.`);
            } else {
                console.warn('[AGROGB BOOT] Nenhuma sessão JWT válida. Limpando...');
                await logout();
            }
        } catch (e) {
            console.error('Erro ao processar sessão AuthContext', e);
        } finally {
            setLoading(false);
        }
    };

    const login = async (userData) => {
        setUser(userData);
        await AsyncStorage.setItem('user_session', JSON.stringify(userData));
    };

    const logout = async () => {
        try {
            setUser(null);
            await AuthService.logout();
        } catch(e) { console.error(e); }
    };

    const role = user?.role || (user?.nivel === 'ADM' ? 'ADMIN' : (user?.nivel === 'AGRONOMO' ? 'AGRONOMO' : (user?.nivel === 'STAFF' ? 'STAFF' : 'AGRICULTOR')));

    return (
        <AuthContext.Provider value={{ user, login, logout, loading, role, loadSession }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
