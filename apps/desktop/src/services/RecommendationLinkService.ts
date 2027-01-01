import { supabase } from './supabase';

export type MobileRecStatus = 'DRAFT' | 'PENDING' | 'APPLIED' | 'CANCELLED';
export type DesktopReceitaStatus = 'rascunho' | 'enviada' | 'aceita' | 'em_execucao' | 'concluida' | 'cancelada' | 'Pendente' | 'Aprovada' | 'Rejeitada';

export interface LinkedReceitaInput {
    receitaId: string;
    agronomistId?: string | null;
    clientId?: string | null;
    fieldId?: string | null;
    title: string;
    instructions?: string;
    method?: string;
    status?: string;
    products?: Array<{
        product?: string;
        dosage?: string | number;
        unit?: string;
        notes?: string;
    }>;
}

export function normalizePlantCount(value: unknown): number {
    if (value === null || value === undefined || value === '') return 0;
    const parsed = parseInt(String(value).replace(/[^\d-]/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return parsed;
}

export function formatPlantCount(value: unknown): string {
    const count = normalizePlantCount(value);
    if (count <= 0) return 'Não informado';
    return `${count.toLocaleString('pt-BR')} plantas`;
}

export type CanonicalReceitaStatus = 'rascunho' | 'enviada' | 'aceita' | 'em_execucao' | 'concluida' | 'cancelada';

export function normalizeReceitaStatus(status?: string | null): CanonicalReceitaStatus {
    const norm = String(status || '').trim().toLowerCase();
    if (['rascunho', 'draft'].includes(norm)) return 'rascunho';
    if (['aceita', 'approved'].includes(norm)) return 'aceita';
    if (['em_execucao', 'execucao', 'in_progress'].includes(norm)) return 'em_execucao';
    if (['concluida', 'concluída', 'aprovada', 'applied'].includes(norm)) return 'concluida';
    if (['cancelada', 'rejeitada', 'recusada', 'cancelled'].includes(norm)) return 'cancelada';
    return 'enviada';
}

export function mapReceitaStatusToRecommendation(status?: string | null): MobileRecStatus {
    const norm = String(status || '').trim().toLowerCase();
    if (['concluida', 'aprovada', 'applied', 'approved'].includes(norm)) return 'APPLIED';
    if (['cancelada', 'rejeitada', 'cancelled'].includes(norm)) return 'CANCELLED';
    if (['rascunho', 'draft'].includes(norm)) return 'DRAFT';
    return 'PENDING';
}

export function mapRecommendationStatusToReceita(status?: string | null): string {
    const norm = String(status || '').trim().toUpperCase();
    if (norm === 'APPLIED') return 'concluida';
    if (norm === 'CANCELLED') return 'cancelada';
    if (norm === 'DRAFT') return 'rascunho';
    return 'enviada';
}

export function mapMethodToRecipeType(method?: string | null): 'GOTEJO' | 'FOLIAR' | 'OUTRO' {
    const norm = String(method || '').trim().toLowerCase();
    if (norm.includes('gotej') || norm.includes('fert') || norm.includes('irrig')) return 'GOTEJO';
    if (norm.includes('foli') || norm.includes('pulv')) return 'FOLIAR';
    return 'OUTRO';
}

function isValidUuid(value?: string | null): boolean {
    if (!value) return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Fase 1 (decisão Bruno 01/01 ~09:45): mantém receitas_adubacao (desktop) e
 * recommendations (mobile) como DUAS TABELAS LIGADAS.
 * Funciona com fallback gracioso caso a migration ainda não tenha sido aplicada.
 */
export async function linkReceitaToRecommendation(input: LinkedReceitaInput): Promise<string | null> {
    if (!input.receitaId || !isValidUuid(input.clientId)) {
        return null;
    }

    try {
        const nowIso = new Date().toISOString();
        const mappedStatus = mapReceitaStatusToRecommendation(input.status);
        const recStatusForDb = mappedStatus === 'DRAFT' ? 'PENDING' : mappedStatus;

        // Fase 4: resolve farm_id real para satisfazer constraint NOT NULL em recommendations
        let resolvedFarmId: string | null = null;
        if (isValidUuid(input.fieldId)) {
            try {
                const { data: fieldRow } = await supabase
                    .from('fields')
                    .select('farm_id')
                    .eq('id', input.fieldId)
                    .maybeSingle();
                if (fieldRow?.farm_id) resolvedFarmId = String(fieldRow.farm_id);
            } catch {
                // Segue para busca por owner_id
            }
        }
        if (!resolvedFarmId && isValidUuid(input.clientId)) {
            try {
                const { data: farmRow } = await supabase
                    .from('farms')
                    .select('id')
                    .eq('owner_id', input.clientId)
                    .limit(1)
                    .maybeSingle();
                if (farmRow?.id) resolvedFarmId = String(farmRow.id);
            } catch {
                // Deixa null caso cliente ainda não tenha fazenda cadastrada
            }
        }

        const appType = mapMethodToRecipeType(input.method);
        const basePayload: Record<string, unknown> = {
            agronomist_id: isValidUuid(input.agronomistId) ? input.agronomistId : null,
            client_id: input.clientId,
            ...(resolvedFarmId ? { farm_id: resolvedFarmId } : {}),
            field_id: isValidUuid(input.fieldId) ? input.fieldId : null,
            title: input.title?.trim() || 'Prescrição Técnica',
            description: input.instructions || '',
            application_type: appType,
            scheduled_date: nowIso.split('T')[0],
            recipe_type: appType,
            recipe_data: (input.products && input.products.length > 0)
                ? input.products
                : [{ product: input.title, dosage: 'Conforme receita', notes: input.instructions || '' }],
            notes: input.instructions || input.title,
            status: recStatusForDb,
            source_platform: 'desktop',
            created_by: isValidUuid(input.agronomistId) ? input.agronomistId : null,
            last_updated: nowIso,
        };

        // Tenta gravar já com o campo receita_adubacao_id (pós-migration)
        let recId: string | null = null;
        const firstTry = await supabase
            .from('recommendations')
            .insert({ ...basePayload, receita_adubacao_id: input.receitaId })
            .select('id')
            .single();

        if (!firstTry.error && firstTry.data?.id) {
            recId = String(firstTry.data.id);
        } else {
            // Fallback antes da migration ser aplicada
            const fallbackTry = await supabase
                .from('recommendations')
                .insert(basePayload)
                .select('id')
                .single();
            if (!fallbackTry.error && fallbackTry.data?.id) {
                recId = String(fallbackTry.data.id);
            }
        }

        if (recId) {
            await supabase
                .from('receitas_adubacao')
                .update({ recommendation_id: recId, updated_at: nowIso })
                .eq('id', input.receitaId);
        }

        return recId;
    } catch (err) {
        console.warn('[RecommendationLinkService] Falha não bloqueante ao ligar receita:', err);
        return null;
    }
}

/**
 * Propaga mudança de status de receitas_adubacao para recommendations ligada.
 */
export async function syncReceitaStatusToRecommendation(
    receitaId: string,
    newReceitaStatus: string,
    recommendationId?: string | null
): Promise<void> {
    try {
        const mapped = mapReceitaStatusToRecommendation(newReceitaStatus);
        const recStatusForDb = mapped === 'DRAFT' ? 'PENDING' : mapped;
        const nowIso = new Date().toISOString();

        let targetRecId = recommendationId || null;
        if (!targetRecId && receitaId) {
            const { data } = await supabase
                .from('receitas_adubacao')
                .select('recommendation_id')
                .eq('id', receitaId)
                .single();
            if (data && 'recommendation_id' in data && data.recommendation_id) {
                targetRecId = String(data.recommendation_id);
            }
        }

        if (targetRecId) {
            await supabase
                .from('recommendations')
                .update({ status: recStatusForDb, last_updated: nowIso })
                .eq('id', targetRecId);
        }
    } catch (err) {
        console.warn('[RecommendationLinkService] Falha não bloqueante ao propagar status:', err);
    }
}
