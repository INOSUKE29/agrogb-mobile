export interface TechnicalVisit {
    id?: string;
    agronomist_id?: string;
    client_id: string;
    farm_id?: string;
    visit_date: string;
    reason: string;
    location?: string;
    status?: 'PENDING' | 'COMPLETED' | 'CANCELLED';
    sync_status?: number;
}

export interface LinkedClient {
    client_id: string;
    nome_completo: string;
    email: string;
    status: string;
    approved_at: string;
    link_type?: string;
}

export interface LinkedAgronomist {
    agronomist_id: string;
    nome_completo: string;
    email: string;
    status: string;
    link_type?: string;
}

export class AgronomistService {
    private supabase: any;

    constructor(supabaseClient: any) {
        this.supabase = supabaseClient;
    }

    // ==========================================
    // CÓDIGOS E VÍNCULOS
    // ==========================================

    async generateOrGetInviteCode(): Promise<string> {
        const { data: userData, error: userError } = await this.supabase.auth.getUser();
        if (userError) throw userError;

        const userId = userData.user.id;

        // Tenta buscar o código existente
        const { data: existing, error: fetchError } = await this.supabase
            .from('agronomist_codes')
            .select('invite_code')
            .eq('agronomist_id', userId)
            .maybeSingle();

        if (existing && existing.invite_code) {
            return existing.invite_code;
        }

        if (fetchError && fetchError.code !== 'PGRST116') {
            console.warn('Aviso ao consultar agronomist_codes:', fetchError);
        }

        // Gera código no padrão AGR-XXXX
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let suffix = '';
        for (let i = 0; i < 4; i++) {
            suffix += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const newCode = `AGR-${suffix}`;

        const { error: insertError } = await this.supabase
            .from('agronomist_codes')
            .insert([{
                agronomist_id: userId,
                invite_code: newCode,
                uuid: crypto.randomUUID(),
                is_deleted: 0,
                last_updated: new Date().toISOString(),
            }]);

        if (insertError) throw insertError;

        return newCode;
    }

    async acceptInvite(inviteCode: string): Promise<boolean> {
        const { data, error } = await this.supabase.rpc('accept_agronomist_invite', {
            p_code: inviteCode.trim().toUpperCase()
        });

        if (error) {
            throw new Error(error.message);
        }

        return Boolean(typeof data === 'object' && data !== null ? data.success : data);
    }

    async getLinkedClients(): Promise<LinkedClient[]> {
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) return [];

        // Busca vínculos sem join frágil de FK para evitar PGRST200
        const { data, error } = await this.supabase
            .from('agronomist_client_links')
            .select('client_id, status, approved_at, link_type')
            .eq('agronomist_id', userData.user.id)
            .eq('status', 'ACTIVE');

        if (error) throw error;

        const links = data || [];
        if (links.length === 0) return [];

        const clientIds = links.map((l: any) => l.client_id).filter(Boolean);
        const profileMap = new Map<string, { nome_completo?: string; full_name?: string; email?: string }>();
        if (clientIds.length > 0) {
            const { data: profiles } = await this.supabase
                .from('profiles')
                .select('id, nome_completo, full_name, email')
                .in('id', clientIds);
            (profiles || []).forEach((p: any) => profileMap.set(p.id, p));
        }

        return links.map((link: any) => {
            const prof = profileMap.get(link.client_id);
            return {
                client_id: link.client_id,
                status: link.status,
                approved_at: link.approved_at,
                link_type: link.link_type || 'CLIENT',
                nome_completo: prof?.nome_completo || prof?.full_name || 'Produtor',
                email: prof?.email || ''
            };
        });
    }

    async getLinkedAgronomist(): Promise<LinkedAgronomist | null> {
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) return null;

        const { data, error } = await this.supabase
            .from('agronomist_client_links')
            .select(`
                agronomist_id,
                status,
                link_type,
                agronomist:profiles!agronomist_id (
                    nome_completo,
                    email
                )
            `)
            .eq('client_id', userData.user.id)
            .eq('status', 'ACTIVE')
            .limit(5);

        if (error && error.code !== 'PGRST116') {
            throw error;
        }

        const rows = (data || []) as any[];
        if (rows.length === 0) return null;
        const selected = rows.find((r) => r.link_type !== 'SELF') || rows[0];

        return {
            agronomist_id: selected.agronomist_id,
            status: selected.status,
            link_type: selected.link_type || 'CLIENT',
            nome_completo: selected.agronomist?.nome_completo || 'Agrônomo',
            email: selected.agronomist?.email || ''
        };
    }

    async revokeAccess(agronomistId: string): Promise<void> {
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) throw new Error("Usuário não autenticado");

        const { error } = await this.supabase
            .from('agronomist_client_links')
            .update({ status: 'REVOKED', last_updated: new Date().toISOString() })
            .eq('agronomist_id', agronomistId)
            .eq('client_id', userData.user.id);

        if (error) throw error;
    }

    async getClientPlantings(clientId: string): Promise<any[]> {
        // Checa se o agrônomo tem acesso ativo a este cliente
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) return [];

        const { data: link } = await this.supabase
            .from('agronomist_client_links')
            .select('status')
            .eq('agronomist_id', userData.user.id)
            .eq('client_id', clientId)
            .eq('status', 'ACTIVE')
            .single();

        if (!link) {
            throw new Error('Acesso negado ou revogado para este produtor.');
        }

        // Se tem acesso, busca os plantios ativos
        const { data, error } = await this.supabase
            .from('areas_plantio')
            .select('*')
            .eq('id_usuario', clientId);

        if (error) {
            console.warn('Erro ao buscar plantios do cliente', error);
            return [];
        }

        return data || [];
    }

    // ==========================================
    // VISITAS TÉCNICAS
    // ==========================================

    async getTechnicalVisits(): Promise<TechnicalVisit[]> {
        const { data, error } = await this.supabase
            .from('technical_visits')
            .select('*')
            .order('visit_date', { ascending: true });

        if (error) throw error;

        return data || [];
    }

    async scheduleTechnicalVisit(visit: TechnicalVisit): Promise<void> {
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) throw new Error("Usuário não autenticado");

        const payload = {
            agronomist_id: userData.user.id,
            client_id: visit.client_id,
            farm_id: visit.farm_id,
            visit_date: visit.visit_date,
            reason: visit.reason,
            location: visit.location,
            status: visit.status || 'PENDING',
            sync_status: 0 // Força o trigger do event-sourcing (PULL mobile)
        };

        const { error } = await this.supabase
            .from('technical_visits')
            .insert([payload]);

        if (error) throw error;
    }
    // ==========================================
    // BIBLIOTECA TÉCNICA
    // ==========================================

    async getBibliotecaPragas(): Promise<any[]> {
        const { data, error } = await this.supabase
            .from('biblioteca_pragas')
            .select('*')
            .order('nome_comum', { ascending: true });
        if (error) throw error;
        return data || [];
    }

    async getBibliotecaDoencas(): Promise<any[]> {
        const { data, error } = await this.supabase
            .from('biblioteca_doencas')
            .select('*')
            .order('nome_comum', { ascending: true });
        if (error) throw error;
        return data || [];
    }

    async getBibliotecaDeficiencias(): Promise<any[]> {
        const { data, error } = await this.supabase
            .from('biblioteca_deficiencias')
            .select('*')
            .order('nutriente', { ascending: true });
        if (error) throw error;
        return data || [];
    }

    async getBibliotecaArtigos(): Promise<any[]> {
        const { data, error } = await this.supabase
            .from('biblioteca_artigos')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    }

    // ==========================================
    // ANÁLISES LABORATORIAIS
    // ==========================================

    async getAnalisesLaboratoriais(): Promise<any[]> {
        const { data, error } = await this.supabase
            .from('analises_laboratoriais')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;

        const rows = data || [];
        const clientIds = Array.from(new Set(rows.map((r: any) => r.cliente_id).filter(Boolean)));
        const profileMap = new Map<string, { nome_completo?: string; full_name?: string }>();
        if (clientIds.length > 0) {
            const { data: profiles } = await this.supabase
                .from('profiles')
                .select('id, nome_completo, full_name')
                .in('id', clientIds);
            (profiles || []).forEach((p: any) => profileMap.set(p.id, p));
        }

        return rows.map((r: any) => ({
            ...r,
            cliente: r.cliente_id ? { nome_completo: profileMap.get(r.cliente_id)?.nome_completo || profileMap.get(r.cliente_id)?.full_name } : null,
        }));
    }

    async createAnaliseLaboratorial(analise: any): Promise<void> {
        const { data: userData } = await this.supabase.auth.getUser();
        if (!userData || !userData.user) throw new Error("Usuário não autenticado");

        const payload = {
            ...analise,
            agronomist_id: userData.user.id
        };

        const { error } = await this.supabase
            .from('analises_laboratoriais')
            .insert([payload]);

        if (error) throw error;
    }
}
