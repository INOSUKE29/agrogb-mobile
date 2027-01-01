import React, { useState, useEffect } from 'react';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Plus, Trash2, Send, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductAutocomplete } from '../common/ProductAutocomplete';
import SearchableSelect from '../common/SearchableSelect';
import { AgronomistService } from '../../../../../packages/services/src/agronomistService';
import { linkReceitaToRecommendation } from '../../services/RecommendationLinkService';
import { sendNotification } from '../../services/NotificationWriterService';

interface Props {
    isAgronomo: boolean;
    onComplete: () => void;
    onCancel: () => void;
}

export default function RecomendacaoWizard({ isAgronomo, onComplete, onCancel: _onCancel }: Props) {
    const { user, clientOverrideId } = useAuth();
    const [submitting, setSubmitting] = useState(false);
    
    // Select options
    const [clientes, setClientes] = useState<{ id: string, name: string, link_type?: string }[]>([]);

    // Simple Form Data
    const [data, setData] = useState({
        cliente_id: clientOverrideId || '',
        talhao_id: '',
        instrucoes: '',
        assinatura_nome: '',
        assinatura_crea: '',
        aplicacoes: [
            {
                id: 'app-1',
                nome: 'Aplicação 1',
                metodo: 'Foliar',
                insumos: [
                    {
                        id: '1',
                        insumo_nome: '',
                        dose: '',
                        unidade: 'ML',
                        calibrador_qty: '100',
                        calibrador_unidade: 'L'
                    }
                ]
            }
        ]
    });

    // Load Clientes
    useEffect(() => {
        if (!isAgronomo) return;
        async function loadClientes() {
            try {
                const agronomistService = new AgronomistService(supabase);
                const links = await agronomistService.getLinkedClients();
                if (links) {
                    setClientes(links.map((c: { client_id: string; nome_completo?: string; nome?: string; name?: string; email?: string; link_type?: string }) => ({
                        id: c.client_id,
                        name: c.nome_completo || c.nome || c.name || c.email || 'Produtor Sem Nome',
                        link_type: c.link_type || 'CLIENT'
                    })));
                }
            } catch (err) {
                console.error('Erro ao carregar clientes vinculados', err);
            }
        }
        loadClientes();
    }, [isAgronomo]);

    // Update field helper
    const updateData = (field: string, value: unknown) => {
        setData(prev => ({ ...prev, [field]: value }));
    };

    // Insumos Helpers
    const addAplicacao = () => {
        const newApp = {
            id: `app-${Date.now()}`,
            nome: `Aplicação ${data.aplicacoes.length + 1}`,
            metodo: 'Foliar',
            insumos: [
                {
                    id: Date.now().toString(),
                    insumo_nome: '',
                    dose: '',
                    unidade: 'ML',
                    calibrador_qty: '100',
                    calibrador_unidade: 'L'
                }
            ]
        };
        updateData('aplicacoes', [...data.aplicacoes, newApp]);
    };

    const removeAplicacao = (appId: string) => {
        if (data.aplicacoes.length <= 1) {
            toast.error('Você precisa de pelo menos uma aplicação.');
            return;
        }
        updateData('aplicacoes', data.aplicacoes.filter(a => a.id !== appId));
    };

    const updateAplicacaoNome = (appId: string, novoNome: string) => {
        const updated = data.aplicacoes.map(app => 
            app.id === appId ? { ...app, nome: novoNome } : app
        );
        updateData('aplicacoes', updated);
    };

    const updateAplicacaoMetodo = (appId: string, novoMetodo: string) => {
        const updated = data.aplicacoes.map(app => 
            app.id === appId ? { ...app, metodo: novoMetodo } : app
        );
        updateData('aplicacoes', updated);
    };

    const addInsumo = (appId: string) => {
        const newRow = {
            id: Date.now().toString(),
            insumo_nome: '',
            dose: '',
            unidade: 'ML',
            calibrador_qty: '100',
            calibrador_unidade: 'L',
        };
        const updated = data.aplicacoes.map(app => 
            app.id === appId ? { ...app, insumos: [...app.insumos, newRow] } : app
        );
        updateData('aplicacoes', updated);
    };

    const updateInsumo = (appId: string, insumoId: string, field: string, value: string) => {
        const updated = data.aplicacoes.map(app => {
            if (app.id === appId) {
                return {
                    ...app,
                    insumos: app.insumos.map(item => item.id === insumoId ? { ...item, [field]: value } : item)
                };
            }
            return app;
        });
        updateData('aplicacoes', updated);
    };

    const removeInsumo = (appId: string, insumoId: string) => {
        const updated = data.aplicacoes.map(app => {
            if (app.id === appId) {
                return {
                    ...app,
                    insumos: app.insumos.filter(i => i.id !== insumoId)
                };
            }
            return app;
        });
        updateData('aplicacoes', updated);
    };

    // Submit
    const handleSubmit = async (status: 'rascunho' | 'enviada') => {
        if (!user?.id) {
            toast.error('Sessão inválida. Faça login novamente.');
            return;
        }
        if (!data.cliente_id && isAgronomo) {
            toast.error('Selecione um cliente antes de salvar.');
            return;
        }
        const allInsumos = data.aplicacoes.flatMap(a => a.insumos).filter(i => i.insumo_nome.trim());
        if (allInsumos.length === 0) {
            toast.error('Adicione pelo menos um produto na receita.');
            return;
        }

        setSubmitting(true);
        try {
            const talhaoTexto = data.talhao_id.trim();
            const isTalhaoUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(talhaoTexto);
            const nomesProdutos = allInsumos.map((i) => i.insumo_nome.trim()).filter(Boolean);
            const tituloProdutos = nomesProdutos.slice(0, 3).join(', ') + (nomesProdutos.length > 3 ? ` (+${nomesProdutos.length - 3})` : '');
            const nomeReceita = talhaoTexto && !isTalhaoUuid
                ? `${talhaoTexto} — ${tituloProdutos}`
                : (tituloProdutos || `Prescrição Técnica — ${new Date().toLocaleDateString('pt-BR')}`);

            const linhasAplicacoes = data.aplicacoes.map((app) => {
                const validItens = app.insumos.filter(i => i.insumo_nome.trim());
                if (validItens.length === 0) return '';
                const itensTxt = validItens
                    .map(i => `- ${i.insumo_nome.trim()}: ${i.dose || '0'} ${i.unidade} / ${i.calibrador_qty || '100'} ${i.calibrador_unidade || 'L'}`)
                    .join('\n');
                return `${app.nome} (${app.metodo}):\n${itensTxt}`;
            }).filter(Boolean);

            const fullInstrucoes = [
                talhaoTexto && !isTalhaoUuid ? `Talhão / Área: ${talhaoTexto}` : '',
                data.instrucoes.trim(),
                linhasAplicacoes.length > 0 ? linhasAplicacoes.join('\n\n') : '',
            ].filter(Boolean).join('\n\n');

            const firstMetodo = data.aplicacoes[0]?.metodo || 'Foliar';
            const nowIso = new Date().toISOString();

            const { data: inserted, error: receitaError } = await supabase
                .from('receitas_adubacao')
                .insert({
                    nome: nomeReceita,
                    tipo: firstMetodo,
                    metodo_aplicacao: firstMetodo,
                    status,
                    agronomist_id: user.id,
                    cliente_id: data.cliente_id || null,
                    talhao_id: isTalhaoUuid ? talhaoTexto : null,
                    instrucoes: fullInstrucoes,
                    assinatura_nome: data.assinatura_nome.trim() || null,
                    assinatura_crea: data.assinatura_crea.trim() || null,
                    assinatura_data: status === 'enviada' ? nowIso : null,
                    is_deleted: 0,
                    updated_at: nowIso,
                })
                .select('id')
                .single();

            if (receitaError) throw receitaError;

            // 2. Inserir itens estruturados em receita_insumos (não bloqueante se policy ainda não existir)
            if (inserted?.id && data.aplicacoes.length > 0) {
                interface ReceitaInsumoInsert {
                    receita_id: string;
                    insumo_nome: string;
                    quantidade: number;
                    unidade_medida: string;
                    dose: number;
                    unidade: string;
                    calibrador_qty: number | null;
                    calibrador_unidade: string;
                    ordem_mistura: number;
                    observacao: string;
                }
                const insumosToInsert: ReceitaInsumoInsert[] = [];
                let ordem = 1;
                data.aplicacoes.forEach(app => {
                    app.insumos.filter(i => i.insumo_nome.trim()).forEach(i => {
                        const doseNum = i.dose ? Number(i.dose) : 0;
                        const calNum = i.calibrador_qty ? Number(i.calibrador_qty) : null;
                        insumosToInsert.push({
                            receita_id: inserted.id,
                            insumo_nome: i.insumo_nome.trim(),
                            quantidade: Number.isFinite(doseNum) ? doseNum : 0,
                            unidade_medida: i.unidade,
                            dose: Number.isFinite(doseNum) ? doseNum : 0,
                            unidade: i.unidade,
                            calibrador_qty: calNum !== null && Number.isFinite(calNum) ? calNum : null,
                            calibrador_unidade: i.calibrador_unidade || 'L',
                            ordem_mistura: ordem++,
                            observacao: app.nome,
                        });
                    });
                });

                if (insumosToInsert.length > 0) {
                    const { error: insumosError } = await supabase
                        .from('receita_insumos')
                        .insert(insumosToInsert);

                    if (insumosError) {
                        console.error('Erro ao salvar insumos estruturados:', insumosError);
                    }
                }
            }

            // Fase 1: mantém receitas_adubacao (desktop) e recommendations (mobile) ligadas
            if (inserted?.id && data.cliente_id) {
                await linkReceitaToRecommendation({
                    receitaId: String(inserted.id),
                    agronomistId: user.id,
                    clientId: data.cliente_id,
                    fieldId: isTalhaoUuid ? talhaoTexto : null,
                    title: nomeReceita,
                    instructions: fullInstrucoes,
                    method: firstMetodo,
                    status,
                    products: allInsumos
                        .filter((i) => i.insumo_nome.trim())
                        .map((i) => ({
                            product: i.insumo_nome.trim(),
                            dosage: i.dose ? `${i.dose} ${i.unidade}` : 'Conforme receita',
                            unit: i.unidade,
                        })),
                });
            }

            // Fase 3: notifica o produtor quando a recomendação é enviada (não rascunho)
            if (status === 'enviada' && data.cliente_id) {
                await sendNotification({
                    recipientId: data.cliente_id,
                    senderId: user.id,
                    title: 'Nova Recomendação Técnica',
                    message: `${nomeReceita} (${firstMetodo})`,
                    type: 'info',
                    category: 'RECOMMENDATION',
                    referenceId: inserted?.id ? String(inserted.id) : null,
                    link: 'RecommendationsList',
                });
            }

            toast.success(status === 'rascunho' ? 'Rascunho salvo!' : 'Receita enviada com sucesso!');
            onComplete();
        } catch (err: unknown) {
            console.error('Erro geral ao salvar:', err);
            toast.error('Erro de conexão ao salvar a receita. Tente novamente mais tarde.');
            // Regra Zero Mocks: Nada de Bypass, propagar falha real.
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex flex-col gap-6 w-full max-w-4xl mx-auto pb-12 animate-fade-in px-4 sm:px-8 mt-6">
            
            {/* Bloco 1: Identificação */}
            <div className="premium-card p-6 rounded-2xl flex flex-col gap-4">
                <h3 className="text-sm font-black text-[var(--color-muted)] uppercase tracking-widest border-b border-[rgba(255,255,255,0.05)] pb-3">
                    1. Identificação Rápida
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {isAgronomo && (
                        <div>
                            <label className="block text-xs font-bold text-[var(--color-muted)] uppercase mb-2">Cliente / Produtor</label>
                            <SearchableSelect
                                value={data.cliente_id}
                                onChange={(val) => updateData('cliente_id', val)}
                                options={clientes.map(c => ({
                                    label: c.link_type === 'SELF' ? `${c.name} (Própria Fazenda - Mesma Pessoa)` : c.name,
                                    value: c.id
                                }))}
                                allowCustom={false}
                                placeholder="Selecione o Cliente..."
                            />
                        </div>
                    )}
                    <div>
                        <label className="block text-xs font-bold text-[var(--color-muted)] uppercase mb-2">Talhão / Área (Opcional)</label>
                        <input
                            type="text"
                            placeholder="Ex: Talhão 01 - Soja"
                            value={data.talhao_id}
                            onChange={(e) => updateData('talhao_id', e.target.value)}
                            className="w-full bg-[#0a192f] border border-[rgba(255,255,255,0.1)] rounded-xl p-3 text-white text-sm focus:border-green-500 outline-none"
                        />
                    </div>
                </div>
            </div>

            {/* Bloco 2: Produtos e Formulação por Aplicação */}
            <div className="flex flex-col gap-6">
                {data.aplicacoes.map((app, appIdx) => (
                    <div key={app.id} className="premium-card p-6 rounded-2xl flex flex-col gap-4 border border-[rgba(255,255,255,0.05)]">
                        
                        {/* Header da Aplicação */}
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 border-b border-[rgba(255,255,255,0.05)] pb-4">
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                                <span className="w-8 h-8 rounded bg-[rgba(255,255,255,0.05)] text-white flex items-center justify-center font-black">
                                    {appIdx + 1}
                                </span>
                                <input
                                    type="text"
                                    value={app.nome}
                                    onChange={e => updateAplicacaoNome(app.id, e.target.value)}
                                    placeholder="Ex: Foliar 1"
                                    className="bg-transparent border-b border-transparent hover:border-[rgba(255,255,255,0.2)] focus:border-green-500 text-lg font-black text-white w-full sm:w-48 px-1 py-1 transition-all outline-none"
                                />
                                <div className="border-l border-[rgba(255,255,255,0.1)] h-6 mx-2 hidden sm:block"></div>
                                <SearchableSelect
                                    value={app.metodo}
                                    onChange={(val) => updateAplicacaoMetodo(app.id, val)}
                                    options={[
                                        { label: 'Via Foliar', value: 'Foliar' },
                                        { label: 'Gotejo / Irrigação', value: 'Gotejo' },
                                        { label: 'Via Solo / Cobertura', value: 'Solo' },
                                        { label: 'Sulco de Plantio', value: 'Sulco' },
                                        { label: 'Trat. de Semente', value: 'Semente' }
                                    ]}
                                    allowCustom={false}
                                    placeholder="Método"
                                />
                            </div>
                            
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => removeAplicacao(app.id)}
                                    className="flex items-center gap-2 text-xs font-bold text-red-400 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors uppercase"
                                    title="Remover este Bloco de Aplicação"
                                >
                                    <Trash2 className="w-4 h-4" /> Excluir Bloco
                                </button>
                                <button
                                    onClick={() => addInsumo(app.id)}
                                    className="flex items-center gap-2 text-xs font-bold text-green-400 bg-green-500/10 hover:bg-green-500/20 px-3 py-1.5 rounded-lg transition-colors uppercase"
                                >
                                    <Plus className="w-4 h-4" /> Novo Insumo
                                </button>
                            </div>
                        </div>
                        
                        {/* Linhas de Insumos da Aplicação */}
                        <div className="flex flex-col gap-3 mt-2">
                            {app.insumos.map((item) => (
                                <div key={item.id} className="flex flex-wrap sm:flex-nowrap gap-3 items-start bg-[#0a192f] p-4 rounded-xl border border-[rgba(255,255,255,0.02)] relative hover:border-[rgba(255,255,255,0.1)] transition-colors">
                                    {/* Insumo */}
                                    <div className="flex-1 min-w-[200px]">
                                        <label className="block text-[10px] font-black text-[var(--color-muted)] uppercase tracking-widest mb-1">Produto</label>
                                        <ProductAutocomplete
                                            value={item.insumo_nome}
                                            onChange={(val) => updateInsumo(app.id, item.id, 'insumo_nome', val)}
                                            placeholder="Nome do produto..."
                                        />
                                    </div>
                                    {/* Dose */}
                                    <div className="w-full sm:w-24">
                                        <label className="block text-[10px] font-black text-[var(--color-muted)] uppercase tracking-widest mb-1">Dose</label>
                                        <input
                                            type="text"
                                            placeholder="Ex: 500"
                                            value={item.dose}
                                            onChange={e => updateInsumo(app.id, item.id, 'dose', e.target.value)}
                                            className="w-full bg-[#112240] border border-[rgba(255,255,255,0.1)] rounded-lg p-2 text-white text-sm focus:border-green-500 outline-none"
                                        />
                                    </div>
                                    {/* Unidade */}
                                    <div className="w-full sm:w-20">
                                        <label className="block text-[10px] font-black text-[var(--color-muted)] uppercase tracking-widest mb-1">Und.</label>
                                        <SearchableSelect
                                            value={item.unidade}
                                            onChange={(val) => updateInsumo(app.id, item.id, 'unidade', val)}
                                            options={[
                                                { label: 'ML', value: 'ML' },
                                                { label: 'L', value: 'L' },
                                                { label: 'GR', value: 'GR' },
                                                { label: 'KG', value: 'KG' }
                                            ]}
                                            allowCustom={false}
                                            placeholder="Und."
                                        />
                                    </div>
                                    {/* Calda */}
                                    <div className="w-full sm:w-32">
                                        <label className="block text-[10px] font-black text-[var(--color-muted)] uppercase tracking-widest mb-1">P/ Quantos L?</label>
                                        <input
                                            type="text"
                                            placeholder="Ex: 100"
                                            value={item.calibrador_qty}
                                            onChange={e => updateInsumo(app.id, item.id, 'calibrador_qty', e.target.value)}
                                            className="w-full bg-[#112240] border border-[rgba(255,255,255,0.1)] rounded-lg p-2 text-white text-sm focus:border-green-500 outline-none"
                                        />
                                    </div>
                                    {/* Excluir */}
                                    <button
                                        onClick={() => removeInsumo(app.id, item.id)}
                                        className="mt-6 p-2 text-[var(--color-muted)] hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                        title="Remover linha"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
                
                {/* Botão de Adicionar Novo Bloco de Aplicação */}
                <div className="flex justify-center mt-2">
                    <button
                        onClick={addAplicacao}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl border border-dashed border-[rgba(255,255,255,0.2)] text-[var(--color-muted)] hover:text-white hover:border-white hover:bg-[rgba(255,255,255,0.05)] transition-all font-bold uppercase tracking-wider text-xs"
                    >
                        <Plus className="w-5 h-5" /> Adicionar Nova Aplicação (Novo Bloco)
                    </button>
                </div>
            </div>

            {/* Bloco 3: Assinatura e Observações */}
            <div className="premium-card p-6 rounded-2xl flex flex-col gap-4">
                <h3 className="text-sm font-black text-[var(--color-muted)] uppercase tracking-widest border-b border-[rgba(255,255,255,0.05)] pb-3">
                    3. Observações e Assinatura
                </h3>
                
                <div>
                    <label className="block text-xs font-bold text-[var(--color-muted)] uppercase mb-2">Instruções Extras (Opcional)</label>
                    <textarea
                        rows={3}
                        placeholder="Ex: Aplicar nas horas mais frescas do dia."
                        value={data.instrucoes}
                        onChange={e => updateData('instrucoes', e.target.value)}
                        className="w-full bg-[#0a192f] border border-[rgba(255,255,255,0.1)] rounded-xl p-3 text-white text-sm focus:border-green-500 outline-none resize-none"
                    />
                </div>

                {isAgronomo && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2 bg-[rgba(255,255,255,0.02)] p-4 rounded-xl border border-[rgba(255,255,255,0.05)]">
                        <div>
                            <label className="block text-xs font-bold text-[var(--color-muted)] uppercase mb-2">Eng. Agrônomo (Nome)</label>
                            <input
                                type="text"
                                value={data.assinatura_nome}
                                onChange={e => updateData('assinatura_nome', e.target.value)}
                                className="w-full bg-transparent border border-[rgba(255,255,255,0.1)] rounded-lg p-2.5 text-white text-sm focus:border-green-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-[var(--color-muted)] uppercase mb-2">CREA</label>
                            <input
                                type="text"
                                value={data.assinatura_crea}
                                onChange={e => updateData('assinatura_crea', e.target.value)}
                                className="w-full bg-transparent border border-[rgba(255,255,255,0.1)] rounded-lg p-2.5 text-white text-sm focus:border-green-500 outline-none"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Ações */}
            <div className="flex flex-col sm:flex-row justify-end gap-3 mt-2">
                <button
                    onClick={() => handleSubmit('rascunho')}
                    disabled={submitting}
                    className="px-6 py-3 rounded-xl border border-[rgba(255,255,255,0.1)] text-white hover:bg-[rgba(255,255,255,0.05)] transition-all font-bold flex items-center justify-center gap-2"
                >
                    <Save className="w-5 h-5" /> Salvar Rascunho
                </button>
                <button
                    onClick={() => handleSubmit('enviada')}
                    disabled={submitting}
                    className="px-8 py-3 rounded-xl bg-green-600 hover:bg-green-500 text-white shadow-lg shadow-green-500/20 transition-all font-bold flex items-center justify-center gap-2"
                >
                    <Send className="w-5 h-5" /> Enviar ao Produtor
                </button>
            </div>
            
        </div>
    );
}
