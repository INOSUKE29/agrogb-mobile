import React, { useState, useEffect, useCallback } from 'react';
import {
    FileText,
    Plus,
    CheckCircle2,
    FileEdit,
    ArrowLeft,
    Leaf,
    Droplet,
    AlertCircle,
    Send,
    Eye,
    Play,
    XCircle,
    CalendarClock,
    CheckCheck,
    X,
} from 'lucide-react';
import { supabase } from '../../services/supabase';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import RecomendacaoWizard from '../../components/recomendacoes/RecomendacaoWizard';
import {
    linkReceitaToRecommendation,
    normalizeReceitaStatus,
    syncReceitaStatusToRecommendation,
} from '../../services/RecommendationLinkService';
import { sendNotification } from '../../services/NotificationWriterService';
import {
    CLASSIFICACAO_CONFIG,
    PRIORIDADE_CONFIG,
    STATUS_CONFIG,
    METODO_CONFIG,
} from '../../constants/recomendacao';

const STATUS_ICON_MAP: Record<string, React.FC<{ className?: string; style?: React.CSSProperties }>> = {
    FileEdit, CalendarClock, Send, Eye, CheckCircle2, Play, CheckCheck, XCircle,
};

interface ReceitaInsumoDetail {
    id?: string;
    insumo_nome?: string;
    dose?: number | string;
    unidade?: string;
    unidade_medida?: string;
    calibrador_qty?: number | string | null;
    calibrador_unidade?: string | null;
    observacao?: string | null;
}

interface RecipeDataItem {
    product?: string;
    name?: string;
    produto?: string;
    dosage?: string | number;
    unit?: string;
}

interface ReceitaItem {
    id: string;
    source: 'receita' | 'recommendation';
    nome?: string;
    status?: string;
    classificacao?: string;
    prioridade?: string;
    metodo_aplicacao?: string;
    instrucoes?: string;
    cliente_id?: string | null;
    cliente_nome?: string;
    agronomist_id?: string | null;
    recommendation_id?: string | null;
    recipe_data?: RecipeDataItem[] | string | null;
    created_at?: string;
}

export default function RecomendacoesScreen() {
    const location = useLocation();
    const isAgronomo = location.pathname.includes('agronomo');

    const [loading, setLoading] = useState(false);
    const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
    const [statusTab, setStatusTab] = useState<string>('enviada');
    const [receitasList, setReceitasList] = useState<ReceitaItem[]>([]);

    // Modal real de detalhe da prescrição
    const [selectedPlano, setSelectedPlano] = useState<ReceitaItem | null>(null);
    const [selectedInsumos, setSelectedInsumos] = useState<ReceitaInsumoDetail[]>([]);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [sendingPlano, setSendingPlano] = useState(false);

    const STATUS_TABS = [
        { key: 'rascunho', label: 'Rascunhos', icon: 'FileEdit', color: '#6B7280' },
        { key: 'enviada', label: 'Enviadas', icon: 'Send', color: '#F59E0B' },
        { key: 'aceita', label: 'Aceitas', icon: 'CheckCircle2', color: '#10B981' },
        { key: 'em_execucao', label: 'Em Execução', icon: 'Play', color: '#8B5CF6' },
        { key: 'concluida', label: 'Concluídas', icon: 'CheckCheck', color: '#059669' },
        { key: 'cancelada', label: 'Recusadas', icon: 'XCircle', color: '#EF4444' },
    ];

    const loadReceitas = useCallback(async () => {
        setLoading(true);
        try {
            const merged: ReceitaItem[] = [];
            const seenRecIds = new Set<string>();
            const seenReceitaIds = new Set<string>();
            const clientIds = new Set<string>();

            const { data: receitasData, error } = await supabase
                .from('receitas_adubacao')
                .select('*')
                .eq('is_deleted', 0)
                .order('created_at', { ascending: false });

            if (error && isAgronomo) {
                console.error('Erro ao carregar receitas:', error);
                toast.error('Erro ao carregar recomendações.', { id: 'load-err' });
            }

            if (Array.isArray(receitasData)) {
                receitasData.forEach((rawRow) => {
                    const row = rawRow as ReceitaItem & { recommendation_id?: string | null };
                    const normStatus = normalizeReceitaStatus(row.status);
                    if (row.id) seenReceitaIds.add(String(row.id));
                    if (row.recommendation_id) seenRecIds.add(String(row.recommendation_id));
                    if (normStatus !== statusTab) return;
                    if (row.cliente_id) clientIds.add(String(row.cliente_id));
                    merged.push({
                        ...row,
                        source: 'receita',
                        status: normStatus,
                    });
                });
            }

            try {
                const { data: recRows } = await supabase
                    .from('recommendations')
                    .select('id, title, description, status, recipe_type, application_type, recipe_data, notes, client_id, agronomist_id, created_at, receita_adubacao_id')
                    .order('created_at', { ascending: false });

                if (Array.isArray(recRows)) {
                    recRows.forEach((recRaw) => {
                        const rec = recRaw as {
                            id: string;
                            title?: string;
                            description?: string;
                            status?: string;
                            recipe_type?: string;
                            application_type?: string;
                            recipe_data?: RecipeDataItem[] | string | null;
                            notes?: string;
                            client_id?: string | null;
                            agronomist_id?: string | null;
                            created_at?: string;
                            receita_adubacao_id?: string | null;
                        };
                        const mappedStatus = normalizeReceitaStatus(rec.status);
                        if (mappedStatus !== statusTab) return;
                        if (seenRecIds.has(String(rec.id))) return;
                        if (rec.receita_adubacao_id && seenReceitaIds.has(String(rec.receita_adubacao_id))) return;
                        if (rec.client_id) clientIds.add(String(rec.client_id));
                        merged.push({
                            id: String(rec.id),
                            source: 'recommendation',
                            nome: rec.title || rec.notes || `Recomendação ${rec.application_type || rec.recipe_type || 'Campo'}`,
                            status: mappedStatus,
                            metodo_aplicacao: rec.application_type || rec.recipe_type || 'OUTRO',
                            instrucoes: rec.notes || rec.description || '',
                            cliente_id: rec.client_id || null,
                            agronomist_id: rec.agronomist_id || null,
                            recommendation_id: String(rec.id),
                            recipe_data: rec.recipe_data || null,
                            created_at: rec.created_at,
                        });
                    });
                }
            } catch {
                // Fallback caso alguma coluna opcional não exista ainda
            }

            if (clientIds.size > 0) {
                try {
                    const { data: profs } = await supabase
                        .from('profiles')
                        .select('id, nome_completo, full_name')
                        .in('id', Array.from(clientIds));
                    const nameMap = new Map<string, string>();
                    ((profs || []) as Array<{ id: string; nome_completo?: string; full_name?: string }>).forEach((p) => {
                        nameMap.set(String(p.id), p.nome_completo || p.full_name || 'Produtor vinculado');
                    });
                    merged.forEach((item) => {
                        if (item.cliente_id) {
                            item.cliente_nome = nameMap.get(String(item.cliente_id)) || 'Produtor vinculado';
                        }
                    });
                } catch {
                    // Mantém exibição sem nome caso RLS impeça
                }
            }

            setReceitasList(merged);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    }, [isAgronomo, statusTab]);

    useEffect(() => {
        if (viewMode === 'list') {
            loadReceitas();
        }
    }, [viewMode, loadReceitas]);

    const openPlanoDetail = async (rec: ReceitaItem) => {
        setSelectedPlano(rec);
        setSelectedInsumos([]);
        setLoadingDetail(true);
        try {
            if (rec.source === 'receita') {
                const { data: insRows } = await supabase
                    .from('receita_insumos')
                    .select('id, insumo_nome, dose, unidade, unidade_medida, calibrador_qty, calibrador_unidade, observacao')
                    .eq('receita_id', rec.id)
                    .order('ordem_mistura', { ascending: true });
                if (Array.isArray(insRows) && insRows.length > 0) {
                    setSelectedInsumos(insRows as ReceitaInsumoDetail[]);
                    return;
                }
            }

            let rawItems: RecipeDataItem[] = [];
            if (Array.isArray(rec.recipe_data)) {
                rawItems = rec.recipe_data;
            } else if (typeof rec.recipe_data === 'string' && rec.recipe_data.trim()) {
                try {
                    const parsed = JSON.parse(rec.recipe_data);
                    if (Array.isArray(parsed)) rawItems = parsed as RecipeDataItem[];
                } catch {
                    rawItems = [];
                }
            } else if (rec.recommendation_id) {
                const { data: linked } = await supabase
                    .from('recommendations')
                    .select('recipe_data')
                    .eq('id', rec.recommendation_id)
                    .maybeSingle();
                if (linked?.recipe_data) {
                    const parsed = typeof linked.recipe_data === 'string'
                        ? JSON.parse(linked.recipe_data)
                        : linked.recipe_data;
                    if (Array.isArray(parsed)) rawItems = parsed as RecipeDataItem[];
                }
            }

            setSelectedInsumos(rawItems.map((it, idx) => ({
                id: `item-${idx}`,
                insumo_nome: it.product || it.name || it.produto || 'Insumo',
                dose: it.dosage || 'Conforme receita',
                unidade: it.unit || '',
            })));
        } catch {
            setSelectedInsumos([]);
        } finally {
            setLoadingDetail(false);
        }
    };

    const handleSendDraftToProducer = async (rec: ReceitaItem) => {
        if (!rec || rec.source !== 'receita') return;
        setSendingPlano(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            const nowIso = new Date().toISOString();
            const { error } = await supabase
                .from('receitas_adubacao')
                .update({ status: 'enviada', updated_at: nowIso })
                .eq('id', rec.id);
            if (error) throw error;

            if (rec.recommendation_id) {
                await syncReceitaStatusToRecommendation(rec.id, 'enviada', rec.recommendation_id);
            } else if (rec.cliente_id) {
                await linkReceitaToRecommendation({
                    receitaId: rec.id,
                    agronomistId: user?.id || rec.agronomist_id || null,
                    clientId: rec.cliente_id,
                    title: rec.nome || 'Prescrição Técnica',
                    instructions: rec.instrucoes || '',
                    method: rec.metodo_aplicacao || 'OUTRO',
                    status: 'enviada',
                    products: selectedInsumos.map((it) => ({
                        product: it.insumo_nome || 'Insumo',
                        dosage: String(it.dose || 'Conforme receita'),
                        unit: it.unidade || it.unidade_medida || '',
                    })),
                });
            }

            if (rec.cliente_id) {
                await sendNotification({
                    recipientId: rec.cliente_id,
                    senderId: user?.id || null,
                    title: 'Nova Recomendação Técnica',
                    message: `${rec.nome || 'Prescrição técnica'} (${rec.metodo_aplicacao || 'Campo'})`,
                    type: 'info',
                    category: 'RECOMMENDATION',
                    referenceId: rec.id,
                    link: 'RecommendationsList',
                });
            }

            toast.success('Plano enviado ao produtor!');
            setSelectedPlano(null);
            setStatusTab('enviada');
            await loadReceitas();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao enviar plano.';
            toast.error(msg);
        } finally {
            setSendingPlano(false);
        }
    };

    const getClassificacaoConfig = (classificacao: string) => {
        return CLASSIFICACAO_CONFIG[classificacao as keyof typeof CLASSIFICACAO_CONFIG]
            || { label: classificacao || 'Técnica', cor: '#6B7280', icon: 'FileText' };
    };

    const getPrioridadeConfig = (prioridade: string) => {
        return PRIORIDADE_CONFIG[prioridade as keyof typeof PRIORIDADE_CONFIG]
            || { label: prioridade || 'Média', cor: '#F59E0B', emoji: '🟡' };
    };

    const getStatusConfig = (status: string) => {
        return STATUS_CONFIG[status as keyof typeof STATUS_CONFIG]
            || { label: status === 'cancelada' ? 'Recusada' : (status || '—'), cor: status === 'cancelada' ? '#EF4444' : '#6B7280', icon: 'FileText' };
    };

    if (viewMode === 'form') {
        return (
            <div className="animate-fade-in h-full flex flex-col">
                <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-[rgba(255,255,255,0.05)]">
                    <button
                        onClick={() => setViewMode('list')}
                        className="flex items-center gap-2 text-sm font-bold text-[var(--color-muted)] hover:text-white transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Voltar à Lista
                    </button>
                    <h2 className="text-lg font-black text-white tracking-tight">
                        Novo Plano Técnico de Aplicação
                    </h2>
                    <div className="w-24" />
                </div>

                <RecomendacaoWizard
                    isAgronomo={isAgronomo}
                    onComplete={() => {
                        setViewMode('list');
                        setStatusTab('enviada');
                    }}
                    onCancel={() => setViewMode('list')}
                />
            </div>
        );
    }

    return (
        <div className="animate-fade-in pb-12 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4 border-b border-[var(--color-border)] pb-6 pt-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
                        <FileText className="w-8 h-8 text-green-500" />
                        Planos Técnicos de Aplicação
                    </h1>
                    <p className="text-[var(--color-muted)] font-medium mt-1">
                        Prescrições agronômicas ligadas ao aplicativo do produtor (zero dados financeiros).
                    </p>
                </div>

                <button
                    onClick={() => setViewMode('form')}
                    className={`flex items-center justify-center gap-2 px-6 py-3 font-bold rounded-xl shadow-lg transition-all hover:scale-105 active:scale-95 text-white cursor-pointer ${
                        isAgronomo
                            ? 'bg-green-600 hover:bg-green-500 shadow-green-500/20'
                            : 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/20'
                    }`}
                >
                    <Plus className="w-5 h-5" />
                    Nova Recomendação
                </button>
            </div>

            <div className="flex gap-2 mb-8 overflow-x-auto pb-1 hide-scrollbar">
                {STATUS_TABS.map((tab) => {
                    const isActive = statusTab === tab.key;
                    const Icon = STATUS_ICON_MAP[tab.icon];
                    return (
                        <button
                            key={tab.key}
                            onClick={() => setStatusTab(tab.key)}
                            className={`flex items-center gap-2 px-4 py-2.5 font-bold rounded-xl border-b-4 transition-all whitespace-nowrap text-sm cursor-pointer ${
                                isActive
                                    ? 'bg-white/10 text-white'
                                    : 'bg-transparent border-transparent text-[var(--color-muted)] hover:bg-white/5'
                            }`}
                            style={{ borderBottomColor: isActive ? tab.color : 'transparent' }}
                        >
                            {Icon && <Icon className="w-4 h-4" style={{ color: isActive ? tab.color : undefined }} />}
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <div className="premium-card rounded-2xl overflow-hidden mt-4">
                {loading ? (
                    <div className="text-center py-12 text-[var(--color-muted)] font-bold">
                        <div className="w-6 h-6 border-2 border-[var(--color-muted)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                        Carregando prescrições...
                    </div>
                ) : receitasList.length === 0 ? (
                    <div className="text-center py-24">
                        <FileText className="w-12 h-12 mx-auto text-[var(--color-muted)] mb-4 opacity-30" />
                        <h3 className="text-xl font-bold text-white mb-2">
                            Nenhuma recomendação com status &quot;{STATUS_TABS.find(t => t.key === statusTab)?.label}&quot;
                        </h3>
                        <p className="text-[var(--color-muted)]">
                            Crie um novo plano técnico para ele aparecer aqui e no celular do produtor.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[rgba(255,255,255,0.05)] bg-[rgba(0,0,0,0.2)]">
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider w-16">Tipo</th>
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider">Identificação</th>
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider hidden lg:table-cell">Prioridade</th>
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider hidden md:table-cell">Data</th>
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider">Status</th>
                                    <th className="p-4 text-xs font-black text-[var(--color-muted)] uppercase tracking-wider text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[rgba(255,255,255,0.02)]">
                                {receitasList.map(rec => {
                                    const classConfig = getClassificacaoConfig(rec.classificacao as string);
                                    const prioConfig = getPrioridadeConfig(rec.prioridade as string);
                                    const statusConfig = getStatusConfig(rec.status as string);

                                    return (
                                        <tr key={`${rec.source}-${rec.id}`} className="hover:bg-[rgba(255,255,255,0.02)] transition-colors group">
                                            <td className="p-4">
                                                <div
                                                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border"
                                                    style={{
                                                        background: `${classConfig.cor}15`,
                                                        borderColor: `${classConfig.cor}30`,
                                                        color: classConfig.cor,
                                                    }}
                                                >
                                                    {rec.classificacao?.includes('praga') || rec.classificacao?.includes('doenca')
                                                        ? <AlertCircle className="w-5 h-5" />
                                                        : rec.classificacao?.includes('nutri') || rec.classificacao?.includes('bio')
                                                            ? <Leaf className="w-5 h-5" />
                                                            : <Droplet className="w-5 h-5" />
                                                    }
                                                </div>
                                            </td>

                                            <td className="p-4">
                                                <h4 className="text-white font-bold text-base">{rec.nome || 'Sem título'}</h4>
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                    <span
                                                        className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
                                                        style={{
                                                            color: classConfig.cor,
                                                            background: `${classConfig.cor}15`,
                                                        }}
                                                    >
                                                        {rec.cliente_nome || classConfig.label}
                                                    </span>
                                                    {rec.metodo_aplicacao && (
                                                        <span className="text-[10px] text-[var(--color-muted)] uppercase">
                                                            • {METODO_CONFIG[rec.metodo_aplicacao as keyof typeof METODO_CONFIG]?.label || rec.metodo_aplicacao}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="p-4 hidden lg:table-cell">
                                                <span className="text-sm font-bold" style={{ color: prioConfig.cor }}>
                                                    {prioConfig.emoji} {prioConfig.label}
                                                </span>
                                            </td>

                                            <td className="p-4 hidden md:table-cell text-[var(--color-muted)] text-sm">
                                                {rec.created_at
                                                    ? new Date(rec.created_at as string).toLocaleDateString('pt-BR')
                                                    : '—'
                                                }
                                            </td>

                                            <td className="p-4">
                                                <span
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                                                    style={{
                                                        color: statusConfig.cor,
                                                        background: `${statusConfig.cor}15`,
                                                        borderColor: `${statusConfig.cor}30`,
                                                    }}
                                                >
                                                    {statusTab === 'enviada' && (
                                                        <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: statusConfig.cor }} />
                                                    )}
                                                    {statusConfig.label.toUpperCase()}
                                                </span>
                                            </td>

                                            <td className="p-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openPlanoDetail(rec)}
                                                    className="bg-transparent hover:bg-[rgba(255,255,255,0.08)] text-white font-bold py-2 px-4 rounded-lg border border-[rgba(255,255,255,0.12)] transition-all text-sm cursor-pointer"
                                                >
                                                    Abrir Plano
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* MODAL REAL DE DETALHE DO PLANO */}
            {selectedPlano && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                    <div className="bg-[#0f223d] border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
                        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                                    {selectedPlano.source === 'recommendation' ? 'Criada no Mobile / Sync' : 'Receituário Desktop'}
                                </p>
                                <h2 className="text-2xl font-black text-white mt-1">{selectedPlano.nome || 'Prescrição Técnica'}</h2>
                                <p className="text-sm text-gray-300 mt-1">
                                    {selectedPlano.cliente_nome ? `Produtor: ${selectedPlano.cliente_nome} • ` : ''}
                                    Via: {selectedPlano.metodo_aplicacao || 'Não informada'}
                                    {selectedPlano.created_at ? ` • ${new Date(selectedPlano.created_at).toLocaleDateString('pt-BR')}` : ''}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedPlano(null)}
                                className="p-1.5 text-gray-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div>
                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-2">Resposta / Status</h3>
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm font-bold text-white">
                                {selectedPlano.status === 'concluida'
                                    ? 'Aplicada / Concluída pelo produtor'
                                    : selectedPlano.status === 'cancelada'
                                        ? 'Recusada pelo produtor'
                                        : selectedPlano.status === 'rascunho'
                                            ? 'Rascunho (ainda não enviado)'
                                            : selectedPlano.status === 'aceita'
                                                ? 'Aceita pelo produtor'
                                                : 'Aguardando resposta do produtor'}
                            </div>
                        </div>

                        <div>
                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-2">Produtos / Insumos</h3>
                            {loadingDetail ? (
                                <p className="text-sm text-gray-400">Carregando insumos...</p>
                            ) : selectedInsumos.length === 0 ? (
                                <p className="text-sm text-gray-400 bg-black/20 rounded-xl p-4 border border-white/5">
                                    Nenhum insumo detalhado neste plano.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {selectedInsumos.map((ins, idx) => (
                                        <div key={ins.id || idx} className="flex items-center justify-between bg-black/20 rounded-xl px-4 py-3 border border-white/5">
                                            <div>
                                                <p className="font-bold text-white">{ins.insumo_nome || 'Insumo'}</p>
                                                {ins.observacao && <p className="text-xs text-gray-400">{ins.observacao}</p>}
                                            </div>
                                            <span className="text-sm font-black text-emerald-400">
                                                {ins.dose ?? '—'} {ins.unidade || ins.unidade_medida || ''}
                                                {ins.calibrador_qty ? ` / ${ins.calibrador_qty} ${ins.calibrador_unidade || 'L'}` : ''}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div>
                            <h3 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-2">Instruções Técnicas</h3>
                            <p className="text-sm text-gray-200 whitespace-pre-wrap bg-black/20 rounded-xl p-4 border border-white/5">
                                {selectedPlano.instrucoes || 'Nenhuma instrução adicional.'}
                            </p>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setSelectedPlano(null)}
                                className="px-5 py-2.5 rounded-xl bg-white/5 text-gray-300 font-bold cursor-pointer"
                            >
                                Fechar
                            </button>
                            {isAgronomo && selectedPlano.status === 'rascunho' && selectedPlano.source === 'receita' && (
                                <button
                                    type="button"
                                    disabled={sendingPlano}
                                    onClick={() => handleSendDraftToProducer(selectedPlano)}
                                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    <Send className="w-4 h-4" />
                                    {sendingPlano ? 'Enviando...' : 'Enviar ao Produtor'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
