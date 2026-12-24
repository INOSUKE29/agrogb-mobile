/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import type { User } from '@supabase/supabase-js';

export type ActiveMode = 'PRODUTOR' | 'AGRONOMO';

interface AuthContextType {
    user: User | null;
    role: string | null;
    activeMode: ActiveMode;
    isProducer: boolean;
    isAgronomist: boolean;
    creaStatus: string;
    canSwitchMode: boolean;
    permissions: string[];
    loading: boolean;
    clientOverrideId: string | null;
    setClientOverrideId: (id: string | null) => void;
    switchMode: (nextMode: ActiveMode) => Promise<void>;
    linkOwnFarmAsSelf: () => Promise<void>;
    signOut: () => Promise<void>;
    hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    role: null,
    activeMode: 'PRODUTOR',
    isProducer: false,
    isAgronomist: false,
    creaStatus: 'PENDING',
    canSwitchMode: false,
    permissions: [],
    loading: true,
    clientOverrideId: null,
    setClientOverrideId: () => {},
    switchMode: async () => {},
    linkOwnFarmAsSelf: async () => {},
    signOut: async () => {},
    hasPermission: () => false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<string | null>(null);
    const [activeMode, setActiveMode] = useState<ActiveMode>('PRODUTOR');
    const [isProducer, setIsProducer] = useState<boolean>(false);
    const [isAgronomist, setIsAgronomist] = useState<boolean>(false);
    const [creaStatus, setCreaStatus] = useState<string>('PENDING');
    const [permissions, setPermissions] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [clientOverrideId, setClientOverrideId] = useState<string | null>(null);

    const fetchRoleAndPermissions = async (userId: string) => {
        setLoading(true);
        try {
            setRole(null);
            setPermissions([]);
            
            // 1. Busca role e flags de perfis duplos em profiles (Fatia 2)
            const { data: profileData } = await supabase
                .from('profiles')
                .select('role, is_producer, is_agronomist, active_mode, crea_status')
                .eq('id', userId)
                .single();
            
            let resolvedRole: string | null = profileData?.role ? String(profileData.role).toUpperCase() : null;
            const resolvedProducer = Boolean(
                profileData?.is_producer ?? (resolvedRole && ['AGRICULTOR', 'PRODUTOR', 'CLIENTE'].includes(resolvedRole))
            );
            const resolvedAgronomist = Boolean(
                profileData?.is_agronomist ?? (resolvedRole === 'AGRONOMO')
            );
            const resolvedCreaStatus = String(
                profileData?.crea_status || (resolvedRole === 'AGRONOMO' ? 'VERIFIED' : 'PENDING')
            ).toUpperCase();
            const resolvedMode: ActiveMode =
                profileData?.active_mode === 'AGRONOMO' || (resolvedAgronomist && !resolvedProducer)
                    ? 'AGRONOMO'
                    : 'PRODUTOR';

            setIsProducer(resolvedProducer);
            setIsAgronomist(resolvedAgronomist);
            setCreaStatus(resolvedCreaStatus);
            setActiveMode(resolvedMode);

            // 2. Novo Motor: Busca as permissões granulares
            const { data: rolesData, error } = await supabase
                .from('user_roles')
                .select(`
                    roles (
                        name,
                        role_permissions (
                            permissions ( name )
                        )
                    )
                `)
                .eq('user_id', userId);
            
            if (!error && rolesData) {
                interface RolePermissionRow {
                    permissions?: { name?: string | null } | null;
                }
                interface UserRoleRow {
                    roles?: {
                        name?: string | null;
                        role_permissions?: RolePermissionRow[] | null;
                    } | null;
                }
                const perms = new Set<string>();
                (rolesData as unknown as UserRoleRow[]).forEach((ur) => {
                    const roleNode = ur.roles;
                    if (roleNode?.name && String(roleNode.name).toUpperCase() === 'ADMIN') {
                        resolvedRole = 'ADMIN';
                    }
                    if (roleNode && roleNode.role_permissions) {
                        roleNode.role_permissions.forEach((rp) => {
                            if (rp.permissions && rp.permissions.name) {
                                perms.add(rp.permissions.name);
                            }
                        });
                    }
                });
                setPermissions(Array.from(perms));
            }

            if (resolvedRole) {
                const isActiveCrea = ['SELF_DECLARED', 'VERIFIED'].includes(resolvedCreaStatus);
                const isVerifiedDual = Boolean(
                    resolvedProducer && resolvedAgronomist && isActiveCrea
                );
                if (isVerifiedDual && resolvedRole.toUpperCase() !== 'ADMIN') {
                    setRole(resolvedMode === 'AGRONOMO' ? 'AGRONOMO' : 'CLIENTE');
                } else {
                    setRole(resolvedRole);
                }
            }
        } catch (error) {
            console.error('Error fetching role/permissions:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const initSession = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            setUser(session?.user || null);
            if (session?.user) {
                fetchRoleAndPermissions(session.user.id);
            } else {
                setLoading(false);
            }
        };

        initSession();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            setUser(session?.user || null);
            if (session?.user) {
                fetchRoleAndPermissions(session.user.id);
            } else {
                setRole(null);
                setActiveMode('PRODUTOR');
                setIsProducer(false);
                setIsAgronomist(false);
                setCreaStatus('PENDING');
                setClientOverrideId(null);
                setPermissions([]);
                setLoading(false);
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    const isActiveCrea = ['SELF_DECLARED', 'VERIFIED'].includes(creaStatus);
    const canSwitchMode = Boolean(isProducer && isAgronomist && isActiveCrea);

    const switchMode = async (nextMode: ActiveMode) => {
        if (!user?.id) throw new Error('Usuário não autenticado.');
        if (nextMode === 'AGRONOMO' && !(isAgronomist && isActiveCrea)) {
            throw new Error('Modo Agrônomo requer registro CREA autodeclarado ou conferido.');
        }
        if (nextMode === 'PRODUTOR' && !isProducer) {
            throw new Error('Modo Produtor requer perfil produtor ativo.');
        }
        const { error } = await supabase
            .from('profiles')
            .update({ active_mode: nextMode })
            .eq('id', user.id);
        if (error) throw new Error(error.message);

        setActiveMode(nextMode);
        setClientOverrideId(null);
        if (role?.toUpperCase() !== 'ADMIN') {
            setRole(nextMode === 'AGRONOMO' ? 'AGRONOMO' : 'CLIENTE');
        }
    };

    const linkOwnFarmAsSelf = async () => {
        if (!user?.id || !canSwitchMode) {
            throw new Error('Requer perfil duplo verificado para vincular a própria fazenda.');
        }
        const { error } = await supabase
            .from('agronomist_client_links')
            .upsert(
                {
                    agronomist_id: user.id,
                    client_id: user.id,
                    status: 'ACTIVE',
                    link_type: 'SELF',
                },
                { onConflict: 'agronomist_id,client_id' }
            );
        if (error) throw new Error(error.message);
    };

    const hasPermission = (perm: string) => {
        if (role?.toUpperCase() === 'ADMIN') return true;
        return permissions.includes(perm);
    };

    return (
        <AuthContext.Provider value={{ user, role, activeMode, isProducer, isAgronomist, creaStatus, canSwitchMode, permissions, loading, clientOverrideId, setClientOverrideId, switchMode, linkOwnFarmAsSelf, signOut: async () => { setClientOverrideId(null); setIsProducer(false); setIsAgronomist(false); setActiveMode('PRODUTOR'); setCreaStatus('PENDING'); await supabase.auth.signOut(); }, hasPermission }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
