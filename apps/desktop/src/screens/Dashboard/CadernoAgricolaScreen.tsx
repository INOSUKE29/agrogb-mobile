import React, { useState, useEffect, useCallback } from 'react';
import { 
    BookOpen, 
    Plus, 
    Leaf, 
    TrendingDown, 
    ShoppingCart, 
    Activity, 
    FileText,
    DollarSign,
    Search,
    Calendar as CalendarIcon
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { sendNotification } from '../../services/NotificationWriterService';

interface TimelineItem {
    id: string;
    tipo: 'COLHEITA' | 'VENDA' | 'CUSTO' | 'COMPRA' | 'PLANTIO' | 'ADUBAÇÃO' | 'APLICAÇÃO' | 'ANOTAÇÃO';
    data: string;
    descricao: string;
    observacao?: string;
    foto_uri?: string | null;
    talhao_nome?: string | null;
    praga_doenca_tag?: string | null;
    foraDoPlano?: boolean;
    conformePlano?: boolean;
    icon: React.ComponentType<{ className?: string }>;
    colorClass: string;
    bgClass: string;
}

interface CadernoRow {
    uuid?: string;
    data?: string;
    data_plantio?: string;
    data_aplicacao?: string;
    data_criacao?: string;
    created_at?: string;
    criado_em?: string;
    cultura?: string;
    cultura_nome?: string;
    talhao_nome?: string;
    quantidade_pes?: number;
    produto?: string;
    quantidade?: number;
    cliente?: string;
    valor?: number;
    tipo?: string;
    valor_total?: number;
    item?: string;
    nome_plano?: string;
    tipo_aplicacao?: string;
    status?: string;
    area_local?: string;
    observacao?: string;
    observacao_usuario?: string;
    foto_uri?: string | null;
    praga_doenca_tag?: string | null;
    produto_nome?: string;
    praga_alvo?: string;
    dose_ha?: number;
    fora_do_plano?: number;
    recommendation_uuid?: string | null;
}

export default function CadernoAgricolaScreen() {
    const { role, activeMode, clientOverrideId } = useAuth();
    const isAgronomoMode = String(activeMode || '').toUpperCase() === 'AGRONOMO' || String(role || '').toUpperCase() === 'AGRONOMO';
    const [timeline, setTimeline] = useState<TimelineItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [fullscreenPhoto, setFullscreenPhoto] = useState<string | null>(null);

    // Form Modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [novaNota, setNovaNota] = useState('');
    const [enviarRecado, setEnviarRecado] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    const fetchTimeline = useCallback(async () => {
        setLoading(true);
        try {
            // Acesso limitado (D1): agrônomo NUNCA lê vendas, custos ou compras (zero R$)
            const emptyRes = Promise.resolve({ data: null as CadernoRow[] | null });
            const aplicacoesQuery = clientOverrideId
                ? supabase.from('aplicacoes').select('*').eq('user_id', clientOverrideId).eq('is_deleted', 0)
                : supabase.from('aplicacoes').select('*').eq('is_deleted', 0);

            const [
                resColheitas,
                resVendas,
                resCustos,
                resCompras,
                resPlantio,
                resNotas,
                resAdubacao,
                resAplicacoes,
                resCadernoNotas
            ] = await Promise.allSettled([
                supabase.from('colheitas').select('*').eq('is_deleted', false),
                isAgronomoMode ? emptyRes : supabase.from('vendas').select('*').eq('is_deleted', false),
                isAgronomoMode ? emptyRes : supabase.from('custos').select('*').eq('is_deleted', false),
                isAgronomoMode ? emptyRes : supabase.from('compras').select('*').eq('is_deleted', false),
                supabase.from('v2_plantios').select('*').or('is_deleted.is.null,is_deleted.eq.0'),
                supabase.from('v2_monitoramentos').select('*').eq('status', 'ANOTACAO').or('is_deleted.is.null,is_deleted.eq.0'),
                supabase.from('planos_adubacao').select('*').eq('is_deleted', false),
                aplicacoesQuery,
                supabase.from('caderno_notas').select('*').eq('is_deleted', 0).order('data', { ascending: false })
            ]);

            const allItems: TimelineItem[] = [];

            // Processar Colheitas
            if (resColheitas.status === 'fulfilled' && resColheitas.value.data) {
                (resColheitas.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'COLHEITA',
                        data: row.data || '',
                        descricao: `${row.cultura} - ${row.produto} (${row.quantidade}kg)`,
                        observacao: row.observacao,
                        icon: Leaf,
                        colorClass: 'text-green-500',
                        bgClass: 'bg-green-500/10'
                    });
                });
            }

            // Processar Vendas
            if (resVendas.status === 'fulfilled' && resVendas.value.data) {
                (resVendas.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'VENDA',
                        data: row.data || '',
                        descricao: `${row.cliente} - ${row.produto} (R$ ${row.valor})`,
                        observacao: row.observacao,
                        icon: DollarSign,
                        colorClass: 'text-blue-500',
                        bgClass: 'bg-blue-500/10'
                    });
                });
            }

            // Processar Custos
            if (resCustos.status === 'fulfilled' && resCustos.value.data) {
                (resCustos.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'CUSTO',
                        data: row.data || '',
                        descricao: `${row.tipo} - ${row.produto} (R$ ${row.valor_total})`,
                        observacao: row.observacao,
                        icon: TrendingDown,
                        colorClass: 'text-red-500',
                        bgClass: 'bg-red-500/10'
                    });
                });
            }

            // Processar Compras
            if (resCompras.status === 'fulfilled' && resCompras.value.data) {
                (resCompras.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'COMPRA',
                        data: row.data || '',
                        descricao: `${row.item} (R$ ${row.valor})`,
                        observacao: row.observacao,
                        icon: ShoppingCart,
                        colorClass: 'text-yellow-500',
                        bgClass: 'bg-yellow-500/10'
                    });
                });
            }

            // Processar Plantio
            if (resPlantio.status === 'fulfilled' && resPlantio.value.data) {
                (resPlantio.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'PLANTIO',
                        data: row.data_plantio || row.data || row.created_at || new Date().toISOString(),
                        descricao: `${row.cultura_nome || row.cultura || 'Plantio'}${row.talhao_nome ? ` — ${row.talhao_nome}` : ''} (${row.quantidade_pes || 0} mudas/sementes)`,
                        observacao: row.observacao,
                        icon: Activity,
                        colorClass: 'text-purple-500',
                        bgClass: 'bg-purple-500/10'
                    });
                });
            }

            // Processar Adubação / Aplicações
            if (resAdubacao.status === 'fulfilled' && resAdubacao.value.data) {
                (resAdubacao.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'ADUBAÇÃO',
                        data: row.data_aplicacao || row.data_criacao || new Date().toISOString(),
                        descricao: `${row.nome_plano} - ${row.cultura} (${row.tipo_aplicacao})`,
                        observacao: `Status: ${row.status} | Área: ${row.area_local || 'N/A'}`,
                        icon: Leaf,
                        colorClass: 'text-green-500',
                        bgClass: 'bg-green-500/10'
                    });
                });
            }


            // Processar Anotações do Caderno
            if (resNotas.status === 'fulfilled' && resNotas.value.data) {
                (resNotas.value.data as CadernoRow[]).forEach((row) => {
                    const text = row.observacao_usuario || row.observacao || '';
                    let tipo: TimelineItem['tipo'] = 'ANOTAÇÃO';
                    let icon = FileText;
                    let colorClass = 'text-gray-400';
                    let bgClass = 'bg-gray-500/10';

                    if (text.toUpperCase().startsWith('[ADUBAÇÃO]')) {
                        tipo = 'ADUBAÇÃO';
                        icon = Leaf;
                        colorClass = 'text-green-500';
                        bgClass = 'bg-green-500/10';
                    }

                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo,
                        data: row.data || row.criado_em || new Date().toISOString(),
                        descricao: 'Nota do Produtor',
                        observacao: text,
                        icon,
                        colorClass,
                        bgClass
                    });
                });
            }

            // Processar Aplicações (P0-3b — zero financeiro, exibe flag FORA DO PLANO)
            if (resAplicacoes.status === 'fulfilled' && resAplicacoes.value.data) {
                (resAplicacoes.value.data as CadernoRow[]).forEach((row) => {
                    const pragaTxt = String(row.praga_alvo || '');
                    const foraDoPlano = Number(row.fora_do_plano) === 1 || pragaTxt.toUpperCase().includes('FORA DO PLANO');
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'APLICAÇÃO',
                        data: row.data || row.created_at || new Date().toISOString(),
                        descricao: `${row.produto_nome || row.produto || 'Aplicação'}${row.dose_ha ? ` • Dose: ${row.dose_ha}/ha` : ''}`,
                        observacao: pragaTxt ? `Alvo: ${pragaTxt}` : (row.observacao || undefined),
                        talhao_nome: row.talhao_nome || null,
                        foraDoPlano,
                        conformePlano: !foraDoPlano && Boolean(row.recommendation_uuid),
                        icon: Activity,
                        colorClass: foraDoPlano ? 'text-amber-400' : 'text-emerald-400',
                        bgClass: foraDoPlano ? 'bg-amber-500/10' : 'bg-emerald-500/10'
                    });
                });
            }

            // Processar Notas de Visita (caderno_notas com foto, talhão e tag)
            if (resCadernoNotas.status === 'fulfilled' && resCadernoNotas.value.data) {
                (resCadernoNotas.value.data as CadernoRow[]).forEach((row) => {
                    allItems.push({
                        id: row.uuid || Math.random().toString(),
                        tipo: 'ANOTAÇÃO',
                        data: row.data || row.created_at || new Date().toISOString(),
                        descricao: row.praga_doenca_tag ? `Visita • ${row.praga_doenca_tag}` : 'Anotação de Visita',
                        observacao: row.observacao || '',
                        foto_uri: row.foto_uri || null,
                        talhao_nome: row.talhao_nome || null,
                        praga_doenca_tag: row.praga_doenca_tag || null,
                        icon: FileText,
                        colorClass: 'text-emerald-400',
                        bgClass: 'bg-emerald-500/10'
                    });
                });
            }

            // Ordenar de forma descendente (mais recente primeiro)
            allItems.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

            setTimeline(allItems);
        } catch (err) {
            console.error('Erro ao montar a timeline', err);
        } finally {
            setLoading(false);
        }
    }, [isAgronomoMode, clientOverrideId]);

    useEffect(() => {
        fetchTimeline();
    }, [fetchTimeline]);



    const handleSaveNota = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!novaNota.trim()) {
            toast.error('Escreva alguma anotação antes de salvar.');
            return;
        }

        setIsSaving(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user?.id) {
                toast.error('Sessão expirada. Faça login novamente.');
                return;
            }
            const nowIso = new Date().toISOString();
            const noteUuid = crypto.randomUUID();
            const targetClientId = clientOverrideId || (isAgronomoMode ? null : user.id);

            const { error: cadernoErr } = await supabase.from('caderno_notas').insert([{
                uuid: noteUuid,
                user_id: targetClientId || user.id,
                agronomist_id: isAgronomoMode ? user.id : null,
                client_id: targetClientId,
                observacao: novaNota.trim(),
                data: nowIso,
                last_updated: nowIso,
                is_deleted: 0
            }]);

            if (cadernoErr) {
                // Fallback antes da migration criar caderno_notas no servidor
                const { error } = await supabase.from('v2_monitoramentos').insert([{
                    uuid: noteUuid,
                    user_id: user.id,
                    usuario_id: user.id,
                    observacao_usuario: novaNota.trim(),
                    status: 'ANOTACAO',
                    nivel_confianca: 'INFORMATIVO',
                    data: nowIso,
                    criado_em: nowIso,
                    is_deleted: 0,
                    last_updated: nowIso
                }]);
                if (error) throw error;
            }

            // Fase 3: envia como recado em v2_notifications quando agrônomo marca a opção
            if (enviarRecado && isAgronomoMode && targetClientId && targetClientId !== user.id) {
                await sendNotification({
                    recipientId: targetClientId,
                    senderId: user.id,
                    title: 'Recado da Visita Técnica',
                    message: novaNota.trim(),
                    type: 'info',
                    category: 'VISIT_NOTE',
                    referenceId: noteUuid,
                    link: 'NotificacoesAlertas',
                });
            }

            toast.success('Anotação salva no Caderno Agrícola!');
            setNovaNota('');
            setEnviarRecado(true);
            setIsModalOpen(false);
            fetchTimeline();
        } catch (err) {
            console.error('Erro ao salvar nota', err);
            toast.error('Não foi possível salvar a anotação.');
        } finally {
            setIsSaving(false);
        }
    };

    const filteredTimeline = timeline.filter(t => 
        t.descricao.toLowerCase().includes(searchTerm.toLowerCase()) || 
        t.observacao?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.tipo.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="animate-fade-in pb-12 max-w-5xl mx-auto">
            
            {/* CABEÇALHO */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4 border-b border-[var(--color-border)] pb-6 sticky top-0 bg-[var(--color-background)] z-10 pt-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
                        <BookOpen className="w-8 h-8 text-blue-500" />
                        Caderno Agrícola Diário
                    </h1>
                    <p className="text-[var(--color-muted)] font-medium mt-1">
                        Histórico cronológico unificado de todas as atividades da propriedade.
                    </p>
                </div>
                
                <button 
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center justify-center gap-2 px-6 py-3 bg-[var(--color-primary)] hover:brightness-110 text-white font-bold rounded-xl shadow-[0_0_20px_rgba(var(--color-primary-rgb),0.3)] hover:shadow-[0_0_30px_rgba(var(--color-primary-rgb),0.5)] transition-all duration-300 shrink-0 hover:-translate-y-0.5 active:scale-95"
                >
                    <Plus className="w-5 h-5" />
                    Nova Anotação
                </button>
            </div>

            {/* BARRA DE BUSCA E FILTRO */}
            <div className="mb-8">
                <div className="relative w-full">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search className="h-5 w-5 text-[var(--color-muted)]" />
                    </div>
                    <input
                        type="text"
                        placeholder="Buscar por tipo de atividade, data, cultura ou observação..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-[var(--color-card)] border border-[var(--color-border)] text-white text-base rounded-2xl focus:ring-2 focus:ring-blue-500 focus:border-transparent block pl-12 p-4 transition-all shadow-sm"
                    />
                </div>
            </div>

            {/* TIMELINE */}
            <div className="relative">
                {/* Linha Vertical da Timeline */}
                <div className="absolute left-8 top-4 bottom-4 w-0.5 bg-[var(--color-border)] hidden sm:block"></div>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <div className="w-10 h-10 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4"></div>
                        <p className="text-[var(--color-muted)] font-bold">Folheando o caderno...</p>
                    </div>
                ) : filteredTimeline.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 glass rounded-3xl border border-[var(--color-border)] shadow-xl relative overflow-hidden group">
                        <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/5 to-transparent opacity-0 group-hover:opacity-100 transition-duration-700"></div>
                        <div className="relative z-10 w-24 h-24 bg-[var(--color-background)]/50 rounded-full flex items-center justify-center mb-6 shadow-inner border border-[var(--color-border)]">
                            <BookOpen className="w-10 h-10 text-[var(--color-muted)]" />
                        </div>
                        <h3 className="relative z-10 text-2xl font-black text-white mb-3">Páginas em branco</h3>
                        <p className="relative z-10 text-[var(--color-muted)] text-center max-w-md text-lg mb-8">
                            Inicie seu caderno de campo agora mesmo. Suas observações diárias viram inteligência de dados amanhã.
                        </p>
                        <button 
                            onClick={() => setIsModalOpen(true)}
                            className="relative z-10 px-6 py-3 rounded-xl flex items-center justify-center gap-2 bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-bold border border-[var(--color-primary)]/30 hover:bg-[var(--color-primary)] hover:text-white transition-all duration-300 active:scale-95 hover:-translate-y-0.5"
                        >
                            <Plus className="w-5 h-5" />
                            Começar a Escrever
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col gap-6">
                        {filteredTimeline.map((item, index) => {
                            const dateObj = new Date(item.data);
                            const formattedDate = dateObj.toLocaleDateString('pt-BR');
                            const formattedTime = dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                            const IconComponent = item.icon;

                            return (
                                <div key={item.id + index} className="relative flex flex-col sm:flex-row gap-6 group">
                                    
                                    {/* Indicador de Timeline (Desktop) */}
                                    <div className="hidden sm:flex flex-col items-center z-10 w-16 shrink-0 mt-2">
                                        <div className={`w-12 h-12 rounded-full ${item.bgClass} border-4 border-[var(--color-background)] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                                            <IconComponent className={`w-5 h-5 ${item.colorClass}`} />
                                        </div>
                                    </div>

                                    {/* Cartão de Conteúdo */}
                                    <div className="flex-1 glass rounded-2xl p-6 border-l-4 hover:-translate-y-1 transition-all duration-300" style={{ borderLeftColor: `var(--color-${item.colorClass.split('-')[1]}-500)` }}>
                                        
                                        {/* Cabeçalho do Cartão */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                                            <div className="flex items-center gap-3">
                                                {/* Indicador Mobile */}
                                                <div className={`sm:hidden w-8 h-8 rounded-full ${item.bgClass} flex items-center justify-center`}>
                                                    <IconComponent className={`w-4 h-4 ${item.colorClass}`} />
                                                </div>
                                                <span className={`px-3 py-1 rounded-full text-xs font-black tracking-wider ${item.bgClass} ${item.colorClass}`}>
                                                    {item.tipo}
                                                </span>
                                                {item.foraDoPlano && (
                                                    <span className="px-2.5 py-1 rounded-full text-[11px] font-black tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                                        FORA DO PLANO
                                                    </span>
                                                )}
                                                {item.conformePlano && (
                                                    <span className="px-2.5 py-1 rounded-full text-[11px] font-black tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                                        CONFORME PLANO
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 text-[var(--color-muted)] text-sm font-bold">
                                                <CalendarIcon className="w-4 h-4" />
                                                {formattedDate} <span className="opacity-50 font-normal">às</span> {formattedTime}
                                            </div>
                                        </div>

                                        {/* Conteúdo Principal */}
                                        <h3 className="text-xl font-bold text-white mb-2">{item.descricao}</h3>
                                        {item.talhao_nome ? (
                                            <p className="text-xs font-bold text-emerald-400 mb-2">
                                                Talhão: {item.talhao_nome}
                                            </p>
                                        ) : null}

                                        {/* Observação (se existir) */}
                                        {item.observacao && (
                                            <div className="mt-3 bg-black/20 p-4 rounded-xl border border-white/5">
                                                <p className="text-[var(--color-muted)] text-sm italic">
                                                    "{item.observacao}"
                                                </p>
                                            </div>
                                        )}

                                        {/* Foto da visita (se existir) */}
                                        {item.foto_uri && (
                                            <button
                                                type="button"
                                                onClick={() => setFullscreenPhoto(item.foto_uri || null)}
                                                className="mt-3 block overflow-hidden rounded-xl border border-white/10 cursor-pointer"
                                            >
                                                <img
                                                    src={item.foto_uri}
                                                    alt="Registro fotográfico da visita"
                                                    className="max-h-56 w-auto object-cover"
                                                />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* MODAL NOVA ANOTAÇÃO */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-[var(--color-card)] border border-[var(--color-border)] w-full max-w-lg rounded-2xl shadow-2xl flex flex-col">
                        <div className="p-6 border-b border-[var(--color-border)] flex justify-between items-center bg-white/[0.02] rounded-t-2xl">
                            <h2 className="text-xl font-bold text-white flex items-center gap-2">
                                <FileText className="w-5 h-5 text-blue-500" />
                                Nova Anotação no Caderno
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="text-[var(--color-muted)] hover:text-white p-1">
                                &times;
                            </button>
                        </div>
                        
                        <div className="p-6">
                            <form id="notaForm" onSubmit={handleSaveNota}>
                                <label className="block text-sm font-bold text-[var(--color-muted)] mb-3">
                                    O que aconteceu hoje na propriedade?
                                </label>
                                <textarea 
                                    rows={5}
                                    required
                                    value={novaNota}
                                    onChange={(e) => setNovaNota(e.target.value)}
                                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white text-base rounded-xl focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none ring-offset-2 ring-offset-[var(--color-card)] block p-4 transition-all resize-none shadow-inner"
                                    placeholder="Ex: Pulverização realizada no Talhão 02 devido à praga identificada. Dia muito quente."
                                />
                                {isAgronomoMode && clientOverrideId && (
                                    <label className="mt-4 flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={enviarRecado}
                                            onChange={(e) => setEnviarRecado(e.target.checked)}
                                            className="w-4 h-4 accent-emerald-500"
                                        />
                                        Enviar também como recado ao produtor (v2_notifications)
                                    </label>
                                )}
                            </form>
                        </div>

                        <div className="p-6 border-t border-[var(--color-border)] flex justify-end gap-3 bg-white/[0.02] rounded-b-2xl">
                            <button 
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-6 py-3 rounded-xl font-bold text-[var(--color-muted)] hover:text-white hover:bg-white/10 transition-all active:scale-95"
                            >
                                Cancelar
                            </button>
                            <button 
                                type="submit"
                                form="notaForm"
                                disabled={isSaving}
                                className="px-6 py-3 rounded-xl font-bold text-white bg-[var(--color-primary)] hover:brightness-110 shadow-[0_0_15px_rgba(var(--color-primary-rgb),0.4)] transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-0.5 active:scale-95"
                            >
                                {isSaving ? 'Gravando...' : 'Registrar Nota'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* VISUALIZADOR DE FOTO EM TELA CHEIA */}
            {fullscreenPhoto && (
                <div
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-6"
                    onClick={() => setFullscreenPhoto(null)}
                >
                    <img
                        src={fullscreenPhoto}
                        alt="Foto da visita ampliada"
                        className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain"
                    />
                </div>
            )}
        </div>
    );
}
