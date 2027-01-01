import React, { useState, useEffect, useCallback } from 'react';
import { FileText, CheckCircle2, Clock, XCircle, User, Calendar, Droplet, Leaf, Eye, Plus, Trash2, ArrowLeft } from 'lucide-react';
import { supabase } from '../../services/supabase';
import toast from 'react-hot-toast';
import { jsPDF } from 'jspdf';
import { useLocation, useNavigate } from 'react-router-dom';
import SearchableSelect from '../../components/common/SearchableSelect';
import {
    linkReceitaToRecommendation,
    normalizeReceitaStatus,
    syncReceitaStatusToRecommendation,
} from '../../services/RecommendationLinkService';
import { sendNotification } from '../../services/NotificationWriterService';

interface ReceitaProduto {
    id: number;
    nome: string;
    funcao: string;
    dose: string;
    unidade: string;
}

interface LinkedClientOption {
    id: string;
    label: string;
}

interface ProductOption {
    label: string;
    value: string;
}

interface ReceitaAgronomica {
    id: string;
    source: 'receita' | 'recommendation';
    agronomist_id?: string | null;
    cliente_id?: string | null;
    cliente_nome?: string;
    recommendation_id?: string | null;
    nome?: string;
    tipo?: string;
    metodo_aplicacao?: string;
    instrucoes?: string;
    status?: string;
    created_at: string;
    produtos?: string;
    recipe_data?: unknown;
    volume_calda?: string | number;
    capacidade_tanque?: string | number;
}

interface ParsedInsumo {
    nome: string;
    funcao?: string;
    dose: string;
    unidade: string;
}

function parseProductsFromRecipeData(raw: unknown): ParsedInsumo[] {
    let arr: unknown[] = [];
    if (Array.isArray(raw)) {
        arr = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) arr = parsed;
        } catch {
            return [];
        }
    }
    return arr.map((entry) => {
        const it = entry as Record<string, unknown>;
        return {
            nome: String(it.product || it.name || it.produto || it.insumo_nome || 'Insumo'),
            funcao: it.funcao ? String(it.funcao) : '',
            dose: String(it.dosage ?? it.dose ?? ''),
            unidade: String(it.unit || it.unidade || it.unidade_medida || ''),
        };
    });
}

export default function ReceituarioAgronomicoScreen() {
    const location = useLocation();
    const navigate = useNavigate();
    const isCliente = location.pathname.includes('/cliente');

    const [receitas, setReceitas] = useState<ReceitaAgronomica[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedReceita, setSelectedReceita] = useState<ReceitaAgronomica | null>(null);
    const [selectedInsumos, setSelectedInsumos] = useState<ParsedInsumo[]>([]);
    const [loadingInsumos, setLoadingInsumos] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Opções reais do Supabase (sem mocks)
    const [linkedClients, setLinkedClients] = useState<LinkedClientOption[]>([]);
    const [productOptions, setProductOptions] = useState<ProductOption[]>([]);

    // Formulário
    const [formTitle, setFormTitle] = useState('');
    const [formInstrucoes, setFormInstrucoes] = useState('');
    const [formTipo, setFormTipo] = useState('Foliar');
    const [formClienteId, setFormClienteId] = useState('');
    const [formVolumeCalda, setFormVolumeCalda] = useState('200');
    const [formCapacidadeTanque, setFormCapacidadeTanque] = useState('600');
    const [formProdutos, setFormProdutos] = useState<ReceitaProduto[]>(() => [
        { id: Date.now(), nome: '', funcao: '', dose: '', unidade: 'L' },
    ]);

    const loadFormOptions = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user?.id) return;

            if (!isCliente) {
                const { data: linkRows } = await supabase
                    .from('agronomist_client_links')
                    .select('client_id, status')
                    .eq('agronomist_id', user.id);

                const ids = ((linkRows || []) as Array<{ client_id?: string; status?: string }>)
                    .filter((r) => String(r.status || '').toUpperCase() === 'ACTIVE' && r.client_id)
                    .map((r) => String(r.client_id));

                if (ids.length > 0) {
                    const { data: profs } = await supabase
                        .from('profiles')
                        .select('id, nome_completo, full_name, propriedade_nome')
                        .in('id', ids);
                    const opts = ((profs || []) as Array<{
                        id: string;
                        nome_completo?: string;
                        full_name?: string;
                        propriedade_nome?: string;
                    }>).map((p) => ({
                        id: String(p.id),
                        label: `${p.nome_completo || p.full_name || 'Produtor vinculado'}${p.propriedade_nome ? ` (${p.propriedade_nome})` : ''}`,
                    }));
                    setLinkedClients(opts);
                    if (opts.length > 0) {
                        setFormClienteId((prev) => prev || opts[0].id);
                    }
                } else {
                    setLinkedClients([]);
                }
            }

            const { data: prodRows } = await supabase
                .from('v2_produtos')
                .select('nome, categoria')
                .or('is_deleted.is.null,is_deleted.eq.false')
                .order('nome', { ascending: true })
                .limit(100);

            if (Array.isArray(prodRows)) {
                const seen = new Set<string>();
                const opts: ProductOption[] = [];
                (prodRows as Array<{ nome?: string; categoria?: string }>).forEach((p) => {
                    const name = String(p.nome || '').trim();
                    if (!name || seen.has(name.toUpperCase())) return;
                    seen.add(name.toUpperCase());
                    opts.push({
                        label: p.categoria ? `${name} (${p.categoria})` : name,
                        value: name,
                    });
                });
                setProductOptions(opts);
            }
        } catch {
            // Mantém listas vazias quando offline (sem mocks)
        }
    }, [isCliente]);

    const fetchReceitas = useCallback(async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            const merged: ReceitaAgronomica[] = [];
            const seenReceitaIds = new Set<string>();
            const seenRecIds = new Set<string>();
            const profileIds = new Set<string>();

            let recQuery = supabase
                .from('receitas_adubacao')
                .select('*')
                .eq('is_deleted', 0)
                .order('created_at', { ascending: false });

            if (user?.id) {
                recQuery = isCliente
                    ? recQuery.eq('cliente_id', user.id)
                    : recQuery.eq('agronomist_id', user.id);
            }

            const { data: receitasData } = await recQuery;
            if (Array.isArray(receitasData)) {
                (receitasData as Array<Record<string, unknown>>).forEach((row) => {
                    const id = String(row.id || '');
                    if (!id) return;
                    seenReceitaIds.add(id);
                    if (row.recommendation_id) seenRecIds.add(String(row.recommendation_id));
                    if (row.cliente_id) profileIds.add(String(row.cliente_id));
                    merged.push({
                        id,
                        source: 'receita',
                        agronomist_id: row.agronomist_id ? String(row.agronomist_id) : null,
                        cliente_id: row.cliente_id ? String(row.cliente_id) : null,
                        recommendation_id: row.recommendation_id ? String(row.recommendation_id) : null,
                        nome: String(row.nome || 'Receituário'),
                        tipo: String(row.tipo || row.metodo_aplicacao || 'Foliar'),
                        metodo_aplicacao: row.metodo_aplicacao ? String(row.metodo_aplicacao) : undefined,
                        instrucoes: row.instrucoes ? String(row.instrucoes) : '',
                        status: normalizeReceitaStatus(row.status ? String(row.status) : null),
                        created_at: String(row.created_at || new Date().toISOString()),
                    });
                });
            }

            // Mescla recommendations criadas no Mobile ainda sem receita ligada
            try {
                let mobileQuery = supabase
                    .from('recommendations')
                    .select('id, agronomist_id, client_id, title, description, notes, application_type, recipe_type, recipe_data, status, created_at, receita_adubacao_id')
                    .order('created_at', { ascending: false })
                    .limit(60);
                if (user?.id) {
                    mobileQuery = isCliente
                        ? mobileQuery.eq('client_id', user.id)
                        : mobileQuery.eq('agronomist_id', user.id);
                }
                const { data: mobRows } = await mobileQuery;
                if (Array.isArray(mobRows)) {
                    (mobRows as Array<Record<string, unknown>>).forEach((r) => {
                        const rid = String(r.id || '');
                        if (!rid || seenRecIds.has(rid)) return;
                        if (r.receita_adubacao_id && seenReceitaIds.has(String(r.receita_adubacao_id))) return;
                        if (r.client_id) profileIds.add(String(r.client_id));
                        merged.push({
                            id: rid,
                            source: 'recommendation',
                            agronomist_id: r.agronomist_id ? String(r.agronomist_id) : null,
                            cliente_id: r.client_id ? String(r.client_id) : null,
                            recommendation_id: rid,
                            nome: String(r.title || `Prescrição ${r.application_type || r.recipe_type || 'Técnica'}`),
                            tipo: String(r.application_type || r.recipe_type || 'Foliar'),
                            instrucoes: String(r.notes || r.description || ''),
                            recipe_data: r.recipe_data,
                            status: normalizeReceitaStatus(r.status ? String(r.status) : null),
                            created_at: String(r.created_at || new Date().toISOString()),
                        });
                    });
                }
            } catch {
                // Fallback gracioso caso alguma coluna opcional não exista
            }

            if (profileIds.size > 0) {
                try {
                    const { data: profs } = await supabase
                        .from('profiles')
                        .select('id, nome_completo, full_name')
                        .in('id', Array.from(profileIds));
                    const nameMap = new Map<string, string>();
                    ((profs || []) as Array<{ id: string; nome_completo?: string; full_name?: string }>).forEach((p) => {
                        nameMap.set(String(p.id), p.nome_completo || p.full_name || 'Produtor vinculado');
                    });
                    merged.forEach((item) => {
                        if (item.cliente_id) {
                            item.cliente_nome = nameMap.get(item.cliente_id) || 'Produtor vinculado';
                        }
                    });
                } catch {
                    // Mantém exibição sem nome
                }
            }

            merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setReceitas(merged);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao buscar receituários.');
        } finally {
            setLoading(false);
        }
    }, [isCliente]);

    useEffect(() => {
        fetchReceitas();
        loadFormOptions();
    }, [fetchReceitas, loadFormOptions]);

    const handleSelectReceita = async (rec: ReceitaAgronomica) => {
        setSelectedReceita(rec);
        setSelectedInsumos([]);
        setLoadingInsumos(true);
        try {
            if (rec.source === 'receita') {
                const { data: insRows } = await supabase
                    .from('receita_insumos')
                    .select('insumo_nome, dose, unidade, unidade_medida, observacao')
                    .eq('receita_id', rec.id)
                    .order('ordem_mistura', { ascending: true });
                if (Array.isArray(insRows) && insRows.length > 0) {
                    setSelectedInsumos((insRows as Array<Record<string, unknown>>).map((row) => ({
                        nome: String(row.insumo_nome || 'Insumo'),
                        funcao: row.observacao ? String(row.observacao) : '',
                        dose: String(row.dose ?? ''),
                        unidade: String(row.unidade || row.unidade_medida || ''),
                    })));
                    return;
                }
            }

            if (rec.recipe_data) {
                setSelectedInsumos(parseProductsFromRecipeData(rec.recipe_data));
                return;
            }

            if (rec.recommendation_id) {
                const { data: linked } = await supabase
                    .from('recommendations')
                    .select('recipe_data')
                    .eq('id', rec.recommendation_id)
                    .maybeSingle();
                if (linked?.recipe_data) {
                    setSelectedInsumos(parseProductsFromRecipeData(linked.recipe_data));
                }
            }
        } catch {
            setSelectedInsumos([]);
        } finally {
            setLoadingInsumos(false);
        }
    };

    const handleRespond = async (rec: ReceitaAgronomica, nextStatus: 'concluida' | 'cancelada') => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            const nowIso = new Date().toISOString();

            if (rec.source === 'receita') {
                const { error } = await supabase
                    .from('receitas_adubacao')
                    .update({ status: nextStatus, updated_at: nowIso })
                    .eq('id', rec.id);
                if (error) throw error;
                await syncReceitaStatusToRecommendation(rec.id, nextStatus, rec.recommendation_id);
            } else {
                const mobileStatus = nextStatus === 'concluida' ? 'APPLIED' : 'CANCELLED';
                const { error } = await supabase
                    .from('recommendations')
                    .update({ status: mobileStatus, last_updated: nowIso })
                    .eq('id', rec.id);
                if (error) throw error;
            }

            if (rec.agronomist_id) {
                await sendNotification({
                    recipientId: rec.agronomist_id,
                    senderId: user?.id || null,
                    title: nextStatus === 'concluida'
                        ? 'Receita aprovada pelo produtor'
                        : 'Receita recusada pelo produtor',
                    message: `${rec.nome || 'Prescrição técnica'} foi marcada como ${nextStatus === 'concluida' ? 'APROVADA/APLICADA' : 'RECUSADA'}.`,
                    type: nextStatus === 'concluida' ? 'success' : 'warning',
                    category: 'RECOMMENDATION_RESPONSE',
                    referenceId: rec.id,
                    link: 'AgronomistRecommendations',
                });
            }

            toast.success(
                nextStatus === 'concluida'
                    ? 'Receita aprovada! Seu agrônomo foi notificado.'
                    : 'Receita recusada! Seu agrônomo foi notificado.'
            );
            setSelectedReceita(null);
            await fetchReceitas();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar a receita.');
        }
    };

    const handleCreatePrescricao = async () => {
        if (!formTitle.trim()) {
            toast.error('Dê um título para a receita.');
            return;
        }
        if (!isCliente && !formClienteId) {
            toast.error('Selecione um produtor vinculado.');
            return;
        }

        setSubmitting(true);
        try {
            const { data: userData } = await supabase.auth.getUser();
            const userId = userData.user?.id;
            if (!userId) {
                toast.error('Sessão expirada. Faça login novamente.');
                return;
            }

            const validProducts = formProdutos.filter((p) => p.nome.trim());
            const produtosResumo = validProducts
                .map((p) => `${p.nome.trim()}${p.dose ? ` (${p.dose} ${p.unidade})` : ''}`)
                .join('; ');

            const fullInstrucoes = [
                formInstrucoes.trim(),
                produtosResumo ? `Produtos: ${produtosResumo}` : '',
                `Calda: ${formVolumeCalda} L/ha | Tanque: ${formCapacidadeTanque} L`,
            ].filter(Boolean).join('\n');

            const nowIso = new Date().toISOString();
            const targetClienteId = isCliente ? userId : formClienteId;

            const { data: inserted, error } = await supabase
                .from('receitas_adubacao')
                .insert([{
                    nome: formTitle.trim(),
                    tipo: formTipo,
                    metodo_aplicacao: formTipo,
                    instrucoes: fullInstrucoes,
                    status: 'enviada',
                    agronomist_id: userId,
                    cliente_id: targetClienteId,
                    is_deleted: 0,
                    updated_at: nowIso,
                }])
                .select('id')
                .single();

            if (error) throw error;

            const receitaId = inserted?.id ? String(inserted.id) : '';
            if (receitaId && validProducts.length > 0) {
                await supabase.from('receita_insumos').insert(
                    validProducts.map((p, idx) => {
                        const doseNum = parseFloat(p.dose) || 0;
                        return {
                            receita_id: receitaId,
                            insumo_nome: p.nome.trim(),
                            quantidade: doseNum,
                            unidade_medida: p.unidade,
                            dose: doseNum,
                            unidade: p.unidade,
                            ordem_mistura: idx + 1,
                            observacao: p.funcao || null,
                        };
                    })
                );
            }

            if (!isCliente && receitaId && targetClienteId) {
                await linkReceitaToRecommendation({
                    receitaId,
                    agronomistId: userId,
                    clientId: targetClienteId,
                    title: formTitle.trim(),
                    instructions: fullInstrucoes,
                    method: formTipo,
                    status: 'enviada',
                    products: validProducts.map((p) => ({
                        product: p.nome.trim(),
                        dosage: p.dose ? `${p.dose} ${p.unidade}` : 'Conforme receita',
                        unit: p.unidade,
                    })),
                });

                await sendNotification({
                    recipientId: targetClienteId,
                    senderId: userId,
                    title: 'Nova Recomendação Técnica',
                    message: `${formTitle.trim()} (${formTipo})`,
                    type: 'info',
                    category: 'RECOMMENDATION',
                    referenceId: receitaId,
                    link: 'RecommendationsList',
                });
            }

            toast.success('Prescrição salva e enviada com sucesso!');
            setIsCreating(false);
            setFormTitle('');
            setFormInstrucoes('');
            setFormProdutos([{ id: Date.now(), nome: '', funcao: '', dose: '', unidade: 'L' }]);
            await fetchReceitas();
        } catch (error: unknown) {
            console.error(error);
            const err = error as { message?: string };
            toast.error(err?.message || 'Erro ao salvar prescrição.');
        } finally {
            setSubmitting(false);
        }
    };

    const addProduto = () => {
        setFormProdutos([...formProdutos, { id: Date.now(), nome: '', funcao: '', dose: '', unidade: 'L' }]);
    };

    const removeProduto = (id: number) => {
        setFormProdutos(formProdutos.filter((p) => p.id !== id));
    };

    const updateProduto = (id: number, field: keyof ReceitaProduto, value: string) => {
        setFormProdutos(formProdutos.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
    };

    const handleExportPDF = () => {
        if (!selectedReceita) return;
        const doc = new jsPDF();
        doc.setFontSize(20);
        doc.text('Receituario Agronomico AgroGB', 20, 20);
        doc.setFontSize(14);
        doc.text(`Prescricao: ${selectedReceita.nome}`, 20, 35);
        doc.text(`Via de Aplicacao: ${selectedReceita.tipo}`, 20, 45);
        doc.text(`Data: ${new Date(selectedReceita.created_at).toLocaleDateString('pt-BR')}`, 20, 55);

        let y = 70;
        if (selectedInsumos.length > 0) {
            doc.setFontSize(12);
            doc.text('Produtos / Insumos:', 20, y);
            y += 8;
            selectedInsumos.forEach((p) => {
                doc.text(`- ${p.nome}: ${p.dose} ${p.unidade}`, 24, y);
                y += 7;
            });
            y += 5;
        }

        doc.setFontSize(12);
        doc.text('Instrucoes Tecnicas:', 20, y);
        const splitText = doc.splitTextToSize(selectedReceita.instrucoes || 'Sem instrucoes.', 170);
        doc.text(splitText, 20, y + 8);

        doc.save(`Receita_${selectedReceita.id}.pdf`);
        toast.success('PDF gerado com sucesso!');
    };

    const handleWhatsAppShare = () => {
        if (!selectedReceita) return;
        let text = `*RECEITA DE APLICACAO: ${(selectedReceita.tipo || '').toUpperCase()}*\n`;
        text += `*Objetivo:* ${selectedReceita.nome}\n`;
        if (selectedInsumos.length > 0) {
            text += `\n*Produtos / Insumos:*\n`;
            selectedInsumos.forEach((p, idx) => {
                text += `${idx + 1}. *${p.nome.toUpperCase()}*: ${p.dose} ${p.unidade}${p.funcao ? ` (${p.funcao})` : ''}\n`;
            });
        }
        text += `\n*Instrucoes Tecnicas:*\n${selectedReceita.instrucoes || 'Nenhuma instrucao adicional.'}`;
        const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
    };

    const renderStatusBadge = (status?: string) => {
        const norm = normalizeReceitaStatus(status);
        if (norm === 'concluida' || norm === 'aceita') {
            return (
                <span className="flex items-center gap-1.5 text-xs font-black tracking-wider text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {norm === 'concluida' ? 'APLICADA / APROVADA' : 'ACEITA'}
                </span>
            );
        }
        if (norm === 'cancelada') {
            return (
                <span className="flex items-center gap-1.5 text-xs font-black tracking-wider text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-1 rounded-full">
                    <XCircle className="w-3.5 h-3.5" /> RECUSADA
                </span>
            );
        }
        if (norm === 'rascunho') {
            return (
                <span className="flex items-center gap-1.5 text-xs font-black tracking-wider text-gray-300 bg-white/10 border border-white/15 px-3 py-1 rounded-full">
                    RASCUNHO
                </span>
            );
        }
        return (
            <span className="flex items-center gap-1.5 text-xs font-black tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" /> AGUARDANDO PRODUTOR
            </span>
        );
    };

    return (
        <div className="animate-fade-in pb-12 space-y-8">
            {/* HERO */}
            <div className="relative rounded-3xl overflow-hidden glass border border-[var(--color-border)] p-8">
                <div className="absolute top-0 right-0 w-96 h-96 bg-[var(--color-primary)]/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-sm font-bold mb-4">
                            <FileText className="w-4 h-4" /> Ecossistema Agro
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight mb-2 flex items-center gap-4">
                            <button type="button" onClick={() => navigate(-1)} className="text-[var(--color-muted)] hover:text-white transition-colors cursor-pointer">
                                <ArrowLeft className="w-8 h-8" />
                            </button>
                            {isCliente ? 'Minhas Receitas' : 'Prescrições Agronômicas'}
                        </h1>
                        <p className="text-[var(--color-muted)] text-lg max-w-xl">
                            {isCliente
                                ? 'Acesse suas receitas técnicas e responda diretamente ao agrônomo.'
                                : 'Emita prescrições reais sincronizadas com o celular do produtor.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => { setIsCreating(true); setSelectedReceita(null); }}
                        className="px-6 py-4 rounded-2xl font-black text-white shadow-lg shadow-[var(--color-primary)]/20 flex items-center justify-center gap-3 transition-all hover:scale-95 active:scale-90 cursor-pointer"
                        style={{ background: 'linear-gradient(135deg, var(--color-primary), #047857)' }}
                    >
                        <FileText className="w-5 h-5" /> {isCliente ? 'Criar Minha Mistura' : 'Nova Prescrição'}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* LISTA */}
                <div className="lg:col-span-1 space-y-4">
                    <h3 className="text-xl font-bold text-white mb-4">Caixa de Entrada</h3>

                    {loading ? (
                        <div className="text-center py-12 text-[var(--color-muted)]">Carregando...</div>
                    ) : receitas.length === 0 ? (
                        <div className="glass p-8 rounded-3xl text-center">
                            <FileText className="w-12 h-12 text-[var(--color-muted)] mx-auto mb-4 opacity-30" />
                            <p className="font-bold text-white mb-1">Nenhuma prescrição</p>
                            <p className="text-sm text-[var(--color-muted)]">
                                {isCliente ? 'Seu agrônomo ainda não enviou receitas.' : 'Emita a primeira prescrição para seus clientes vinculados.'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {receitas.map((rec) => {
                                const norm = normalizeReceitaStatus(rec.status);
                                return (
                                    <div
                                        key={`${rec.source}-${rec.id}`}
                                        onClick={() => { setIsCreating(false); handleSelectReceita(rec); }}
                                        className={`glass p-5 rounded-2xl cursor-pointer transition-all border ${
                                            selectedReceita?.id === rec.id
                                                ? 'border-[var(--color-primary)] bg-white/5'
                                                : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/50 hover:bg-white/[0.02]'
                                        }`}
                                    >
                                        <div className="flex justify-between items-start mb-2">
                                            <h4 className="font-bold text-white truncate max-w-[75%]">{rec.nome || 'Receituário'}</h4>
                                            {norm === 'enviada' && <span className="w-2.5 h-2.5 bg-amber-400 rounded-full animate-pulse" />}
                                            {(norm === 'concluida' || norm === 'aceita') && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                                            {norm === 'cancelada' && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)] mb-3">
                                            <User className="w-3.5 h-3.5" /> {isCliente ? 'Agrônomo Responsável' : (rec.cliente_nome || 'Produtor vinculado')}
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs bg-white/5 px-2 py-1 rounded-md text-[var(--color-muted)] font-medium">
                                                Via {rec.tipo || 'Foliar'}
                                            </span>
                                            <span className="text-xs font-bold text-white">
                                                {new Date(rec.created_at).toLocaleDateString('pt-BR')}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* DETALHES / FORMULÁRIO */}
                <div className="lg:col-span-2">
                    {isCreating ? (
                        <div className="glass h-full rounded-3xl flex flex-col border border-[var(--color-border)] animate-fade-in-up">
                            <div className="p-8 border-b border-[var(--color-border)]">
                                <h2 className="text-3xl font-black text-white">
                                    {isCliente ? 'Criar Minha Mistura' : 'Emitir Receituário'}
                                </h2>
                                <p className="text-[var(--color-muted)] mt-1">
                                    {isCliente
                                        ? 'Registre sua mistura com produtos cadastrados.'
                                        : 'Os dados são vinculados ao aplicativo móvel e notificam o produtor.'}
                                </p>
                            </div>
                            <div className="p-8 space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                            Produtor / Fazenda
                                        </label>
                                        {isCliente ? (
                                            <div className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl py-3 px-4 text-white/60 font-bold">
                                                Minha Fazenda
                                            </div>
                                        ) : linkedClients.length === 0 ? (
                                            <div className="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl py-3 px-4 text-amber-300 text-sm font-bold">
                                                Nenhum produtor vinculado ativo encontrado.
                                            </div>
                                        ) : (
                                            <SearchableSelect
                                                value={formClienteId}
                                                onChange={(val) => setFormClienteId(val)}
                                                options={linkedClients.map((c) => ({ label: c.label, value: c.id }))}
                                                placeholder="Selecione o produtor vinculado..."
                                                allowCustom={false}
                                            />
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                            Via de Aplicação
                                        </label>
                                        <SearchableSelect
                                            value={formTipo}
                                            onChange={(val) => setFormTipo(val)}
                                            options={[
                                                { label: 'Foliar', value: 'Foliar' },
                                                { label: 'Solo (Fertirrigação / Gotejo)', value: 'Gotejo' },
                                                { label: 'Tratamento de Sementes', value: 'Semente' },
                                            ]}
                                            allowCustom={false}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                        Título da Prescrição
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Ex: Pulverização Preventiva - Ferrugem"
                                        value={formTitle}
                                        onChange={(e) => setFormTitle(e.target.value)}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl py-3 px-4 text-white font-bold"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                            Volume de Calda (L/ha)
                                        </label>
                                        <input
                                            type="number"
                                            value={formVolumeCalda}
                                            onChange={(e) => setFormVolumeCalda(e.target.value)}
                                            className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl py-3 px-4 text-white font-bold"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                            Capacidade Tanque (L)
                                        </label>
                                        <input
                                            type="number"
                                            value={formCapacidadeTanque}
                                            onChange={(e) => setFormCapacidadeTanque(e.target.value)}
                                            className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl py-3 px-4 text-white font-bold"
                                        />
                                    </div>
                                </div>

                                <div className="p-5 border border-white/10 bg-white/5 rounded-2xl space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-white uppercase tracking-wider">Produtos e Insumos</h3>
                                        <button type="button" onClick={addProduto} className="text-xs font-bold text-[var(--color-primary)] flex items-center gap-1 cursor-pointer">
                                            <Plus className="w-4 h-4" /> ADICIONAR
                                        </button>
                                    </div>
                                    {formProdutos.map((prod) => (
                                        <div key={prod.id} className="grid grid-cols-12 gap-3 items-end bg-black/20 p-3 rounded-xl border border-white/5">
                                            <div className="col-span-12 md:col-span-4">
                                                <label className="block text-[10px] font-bold text-[var(--color-muted)] uppercase mb-1">Produto</label>
                                                <SearchableSelect
                                                    value={prod.nome}
                                                    onChange={(val) => updateProduto(prod.id, 'nome', val)}
                                                    options={productOptions}
                                                    placeholder="Buscar ou digitar..."
                                                    allowCustom={true}
                                                />
                                            </div>
                                            <div className="col-span-12 md:col-span-3">
                                                <label className="block text-[10px] font-bold text-[var(--color-muted)] uppercase mb-1">Função</label>
                                                <SearchableSelect
                                                    value={prod.funcao}
                                                    onChange={(val) => updateProduto(prod.id, 'funcao', val)}
                                                    options={[
                                                        { label: 'Inseticida', value: 'Inseticida' },
                                                        { label: 'Fungicida', value: 'Fungicida' },
                                                        { label: 'Herbicida', value: 'Herbicida' },
                                                        { label: 'Acaricida', value: 'Acaricida' },
                                                        { label: 'Fertilizante Foliar', value: 'Fertilizante Foliar' },
                                                        { label: 'Adjuvante', value: 'Adjuvante' },
                                                    ]}
                                                    placeholder="Selecione..."
                                                    allowCustom={true}
                                                />
                                            </div>
                                            <div className="col-span-8 md:col-span-3">
                                                <label className="block text-[10px] font-bold text-[var(--color-muted)] uppercase mb-1">Dose / ha</label>
                                                <input
                                                    type="number"
                                                    placeholder="150"
                                                    value={prod.dose}
                                                    onChange={(e) => updateProduto(prod.id, 'dose', e.target.value)}
                                                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg py-2 px-3 text-white text-sm"
                                                />
                                            </div>
                                            <div className="col-span-3 md:col-span-1">
                                                <label className="block text-[10px] font-bold text-[var(--color-muted)] uppercase mb-1">Un</label>
                                                <SearchableSelect
                                                    value={prod.unidade}
                                                    onChange={(val) => updateProduto(prod.id, 'unidade', val)}
                                                    options={[
                                                        { label: 'L', value: 'L' },
                                                        { label: 'mL', value: 'mL' },
                                                        { label: 'Kg', value: 'Kg' },
                                                        { label: 'g', value: 'g' },
                                                    ]}
                                                    allowCustom={false}
                                                />
                                            </div>
                                            <div className="col-span-1 flex justify-center pb-2">
                                                <button type="button" onClick={() => removeProduto(prod.id)} className="text-red-400 hover:text-red-300 cursor-pointer">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
                                        Instruções Técnicas e Modo de Aplicação
                                    </label>
                                    <textarea
                                        rows={4}
                                        placeholder="Descreva as dosagens por hectare, horário recomendado..."
                                        value={formInstrucoes}
                                        onChange={(e) => setFormInstrucoes(e.target.value)}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl py-3 px-4 text-white font-bold resize-none"
                                    />
                                </div>
                            </div>
                            <div className="p-8 border-t border-[var(--color-border)] flex justify-end gap-4">
                                <button type="button" onClick={() => setIsCreating(false)} className="px-6 py-3 rounded-xl border border-[var(--color-border)] font-bold text-white hover:bg-white/5 cursor-pointer">
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={handleCreatePrescricao}
                                    className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-black text-white shadow-lg shadow-indigo-500/20 cursor-pointer disabled:opacity-50"
                                >
                                    {submitting ? 'Enviando...' : (isCliente ? 'Salvar Minha Receita' : 'Assinar e Enviar Receita')}
                                </button>
                            </div>
                        </div>
                    ) : !selectedReceita ? (
                        <div className="glass h-full min-h-[500px] rounded-3xl flex flex-col items-center justify-center p-8 text-center border border-[var(--color-border)] border-dashed">
                            <Eye className="w-16 h-16 text-[var(--color-muted)] mb-4 opacity-20" />
                            <h3 className="text-2xl font-black text-white mb-2">Selecione uma Prescrição</h3>
                            <p className="text-[var(--color-muted)] max-w-sm">
                                Clique em um dos receituários na lista ao lado para visualizar os detalhes, dosagens e status real.
                            </p>
                        </div>
                    ) : (
                        <div className="glass rounded-3xl overflow-hidden flex flex-col border border-[var(--color-border)] animate-fade-in-up">
                            <div className="p-8 border-b border-[var(--color-border)] relative">
                                <div className="flex justify-between items-start relative z-10 gap-4">
                                    <div>
                                        {renderStatusBadge(selectedReceita.status)}
                                        <h2 className="text-3xl font-black text-white mt-4 mb-2">{selectedReceita.nome || 'Receituário'}</h2>
                                        <div className="flex flex-wrap gap-4 text-sm font-medium text-[var(--color-muted)]">
                                            <span className="flex items-center gap-1.5">
                                                <Calendar className="w-4 h-4" /> {new Date(selectedReceita.created_at).toLocaleDateString('pt-BR')}
                                            </span>
                                            <span className="flex items-center gap-1.5">
                                                {selectedReceita.tipo === 'Foliar' ? <Leaf className="w-4 h-4 text-green-400" /> : <Droplet className="w-4 h-4 text-blue-400" />}
                                                Via {selectedReceita.tipo || 'Não informada'}
                                            </span>
                                            {selectedReceita.cliente_nome && (
                                                <span className="flex items-center gap-1.5">
                                                    <User className="w-4 h-4" /> {selectedReceita.cliente_nome}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button type="button" onClick={handleExportPDF} className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-xl text-xs font-bold border border-white/10 flex items-center gap-1 cursor-pointer">
                                            <FileText className="w-3.5 h-3.5" /> PDF
                                        </button>
                                        <button type="button" onClick={handleWhatsAppShare} className="px-4 py-2 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded-xl text-xs font-bold border border-green-500/20 flex items-center gap-1 cursor-pointer">
                                            Compartilhar
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 space-y-8 bg-white/[0.01]">
                                <div>
                                    <h3 className="text-sm font-black text-[var(--color-muted)] uppercase tracking-widest mb-4">Itens Prescritos</h3>
                                    <div className="bg-[var(--color-background)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
                                        <div className="grid grid-cols-12 gap-4 p-4 border-b border-[var(--color-border)] bg-white/5 font-bold text-xs uppercase tracking-wider text-[var(--color-muted)]">
                                            <div className="col-span-6">Produto / Insumo</div>
                                            <div className="col-span-6 text-right">Dose Recomendada</div>
                                        </div>
                                        {loadingInsumos ? (
                                            <div className="p-6 text-center text-sm text-[var(--color-muted)]">Carregando itens...</div>
                                        ) : selectedInsumos.length === 0 ? (
                                            <div className="p-6 text-center text-sm text-[var(--color-muted)]">
                                                Nenhum produto detalhado nesta receita.
                                            </div>
                                        ) : (
                                            selectedInsumos.map((p, idx) => (
                                                <div key={idx} className="grid grid-cols-12 gap-4 p-4 border-b border-[var(--color-border)] text-sm items-center">
                                                    <div className="col-span-6">
                                                        <div className="font-bold text-white">{p.nome.toUpperCase()}</div>
                                                        {p.funcao && <div className="text-[10px] text-[var(--color-primary)] uppercase font-black tracking-widest">{p.funcao}</div>}
                                                    </div>
                                                    <div className="col-span-6 text-right font-black text-emerald-400">
                                                        {p.dose || 'Conforme receita'} {p.unidade}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-sm font-black text-[var(--color-muted)] uppercase tracking-widest mb-4">Instruções do Agrônomo</h3>
                                    <div className="bg-amber-500/10 border-l-4 border-amber-500 p-5 rounded-r-2xl">
                                        <p className="text-amber-200 text-sm leading-relaxed whitespace-pre-wrap">
                                            {selectedReceita.instrucoes || 'Nenhuma instrução especial foi adicionada.'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {(() => {
                                const norm = normalizeReceitaStatus(selectedReceita.status);
                                if (isCliente && norm === 'enviada') {
                                    return (
                                        <div className="p-8 border-t border-[var(--color-border)] bg-white/[0.02] flex flex-col sm:flex-row gap-4 items-center justify-end">
                                            <button
                                                type="button"
                                                onClick={() => handleRespond(selectedReceita, 'cancelada')}
                                                className="w-full sm:w-auto px-6 py-3 rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 font-bold cursor-pointer"
                                            >
                                                Recusar / Solicitar Revisão
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleRespond(selectedReceita, 'concluida')}
                                                className="w-full sm:w-auto px-8 py-3 rounded-xl bg-green-600 hover:bg-green-500 text-white font-black shadow-lg shadow-green-500/20 flex items-center justify-center gap-2 cursor-pointer"
                                            >
                                                <CheckCircle2 className="w-5 h-5" /> Aprovar Execução
                                            </button>
                                        </div>
                                    );
                                }
                                return (
                                    <div className="p-8 border-t border-[var(--color-border)] bg-white/[0.02]">
                                        <div className={`w-full py-4 rounded-xl text-center font-bold border ${
                                            norm === 'concluida' || norm === 'aceita'
                                                ? 'bg-green-500/10 border-green-500/30 text-green-400'
                                                : norm === 'cancelada'
                                                    ? 'bg-red-500/10 border-red-500/30 text-red-400'
                                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                        }`}>
                                            {norm === 'concluida' || norm === 'aceita'
                                                ? 'Receita aprovada / aplicada pelo produtor.'
                                                : norm === 'cancelada'
                                                    ? 'Receita recusada pelo produtor.'
                                                    : 'Aguardando resposta do produtor.'}
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
