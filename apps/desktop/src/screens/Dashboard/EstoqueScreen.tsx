import React, { useState, useEffect } from 'react';
import { supabase } from '../../services/supabase';
import { Package, Search, ArrowDownCircle, ArrowUpCircle, Filter, Activity, Box, Tag, Layers, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import DraggableModal from '../../components/common/DraggableModal';
import { useAuth } from '../../contexts/AuthContext';
import SearchableSelect from '../../components/common/SearchableSelect';

interface EstoqueItem {
    uuid: string;
    produto_uuid?: string;
    produto: string;
    categoria?: string;
    unidade?: string;
    preco_venda?: number;
    quantidade: number;
    last_updated?: string;
}

interface ProdutoEstoqueItem {
    id?: string;
    uuid?: string;
    nome: string;
    categoria?: string;
    unidade_medida?: string;
    unidade?: string;
    preco_venda?: number;
    preco_unitario?: number;
}

export default function EstoqueScreen() {
    const { user, role, activeMode, clientOverrideId } = useAuth();
    const isAgronomoMode = String(activeMode || '').toUpperCase() === 'AGRONOMO' || String(role || '').toUpperCase() === 'AGRONOMO';
    const [estoque, setEstoque] = useState<EstoqueItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<boolean>(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'TODOS' | 'EM_ESTOQUE' | 'FALTA'>('TODOS');
    const [filterCategoria, setFilterCategoria] = useState('TODAS');
    const [showModal, setShowModal] = useState(false);
    const [modalType, setModalType] = useState<'ENTRADA' | 'SAIDA'>('ENTRADA');

    // Formulário do Modal
    const [produtos, setProdutos] = useState<ProdutoEstoqueItem[]>([]);
    const [produtoId, setProdutoId] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [origem, setOrigem] = useState('COMPRA'); // ou VENDA, ADUBAÇÃO, etc

    const fetchEstoque = async () => {
        try {
            setLoading(true);
            setError(false);
            const targetUserId = clientOverrideId || user?.id || null;
            // v2_estoque_atual query without explicit join to avoid PGRST200
            let estoqueQuery = supabase
                .from('v2_estoque_atual')
                .select('*')
                .or('is_deleted.is.null,is_deleted.eq.false')
                .order('last_updated', { ascending: false });
            if (isAgronomoMode && !clientOverrideId && user?.id) {
                const { data: linkRows } = await supabase
                    .from('agronomist_client_links')
                    .select('client_id, status')
                    .eq('agronomist_id', user.id);
                const linkedIds = (linkRows || [])
                    .filter((l: { client_id?: string; status?: string }) => String(l.status || '').toUpperCase() === 'ACTIVE' && l.client_id)
                    .map((l: { client_id: string }) => l.client_id);
                if (linkedIds.length === 0) {
                    setEstoque([]);
                    return;
                }
                estoqueQuery = estoqueQuery.in('usuario_id', linkedIds);
            } else if (targetUserId) {
                estoqueQuery = estoqueQuery.eq('usuario_id', targetUserId);
            }
            const { data, error: queryError } = await estoqueQuery;

            // Fetch produtos separately (tenta v2_produtos e catálogo global se existir)
            let produtosData: ProdutoEstoqueItem[] = [];
            const prodResponse = await supabase.from('v2_produtos').select('*').order('nome');
            if (!prodResponse.error && prodResponse.data) {
                produtosData = prodResponse.data as ProdutoEstoqueItem[];
            }
            setProdutos(produtosData);

            if (queryError) {
                // If it fails, fallback to old estoque table just in case
                const fallback = await supabase.from('estoque').select('*').order('created_at', { ascending: false });
                if (fallback.error) {
                    throw queryError;
                } else {
                    setEstoque((fallback.data as EstoqueItem[]) || []);
                    return;
                }
            }
            
            // Normalize data to expected format
            const normalizedData: EstoqueItem[] = (data || []).map(item => {
                const targetProdId = item.produto_uuid || item.produto_id;
                const prod: Partial<ProdutoEstoqueItem> = produtosData.find(p => String(p.uuid || p.id) === String(targetProdId)) || {};
                return {
                    uuid: item.uuid || item.id,
                    produto_uuid: targetProdId,
                    produto: prod.nome || item.produto || 'Produto Desconhecido',
                    categoria: prod.categoria || 'Insumo',
                    unidade: prod.unidade_medida || prod.unidade || 'UN',
                    preco_venda: prod.preco_venda || prod.preco_unitario || 0,
                    quantidade: item.quantidade,
                    last_updated: item.last_updated || item.created_at
                };
            });

            setEstoque(normalizedData);
        } catch (err: unknown) {
            console.error('Erro ao buscar estoque:', err);
            setError(true);
            toast.error('Não foi possível carregar o estoque. Verifique sua conexão.', { id: 'fetch-estoque' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchEstoque();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clientOverrideId, user?.id]);

    const handleTransaction = async (e: React.FormEvent) => {
        e.preventDefault();
        const qtdNum = parseFloat(quantidade);
        if (!produtoId) {
            toast.error('Selecione um produto do catálogo.', { id: 'form-error' });
            return;
        }
        if (isNaN(qtdNum) || qtdNum <= 0) {
            toast.error('Informe uma quantidade válida maior que zero.', { id: 'form-error' });
            return;
        }

        try {
            const { data: userData } = await supabase.auth.getUser();
            const userId = userData.user?.id;
            if (!userId) {
                toast.error('Sessão expirada. Faça login novamente.', { id: 'auth-error' });
                return;
            }

            const { data: existingStock } = await supabase
                .from('v2_estoque_atual')
                .select('*')
                .eq('produto_uuid', produtoId)
                .eq('usuario_id', userId)
                .maybeSingle();

            const nowIso = new Date().toISOString();
            let novaQuantidade = modalType === 'ENTRADA' ? qtdNum : -qtdNum;

            if (existingStock) {
                novaQuantidade = Number(existingStock.quantidade || 0) + novaQuantidade;
                if (novaQuantidade < 0) {
                    toast.error('Saldo em estoque insuficiente para esta saída!', { id: 'stock-error' });
                    return;
                }
                
                const { error: updError } = await supabase
                    .from('v2_estoque_atual')
                    .update({ quantidade: novaQuantidade, last_updated: nowIso, is_deleted: false })
                    .eq('uuid', existingStock.uuid);
                
                if (updError) throw updError;

            } else {
                if (modalType === 'SAIDA') {
                    toast.error('Produto não encontrado no estoque para realizar a saída!', { id: 'stock-error' });
                    return;
                }
                
                const { error: insError } = await supabase
                    .from('v2_estoque_atual')
                    .insert([{ 
                        uuid: crypto.randomUUID(),
                        usuario_id: userId,
                        produto_uuid: produtoId, 
                        quantidade: novaQuantidade, 
                        last_updated: nowIso,
                        is_deleted: false
                    }]);
                
                if (insError) throw insError;
            }

            // Registrar na tabela de Movimentações real (v2_estoque_movimentacoes)
            const { error: movErr } = await supabase
                .from('v2_estoque_movimentacoes')
                .insert([{
                    uuid: crypto.randomUUID(),
                    usuario_id: userId,
                    produto_uuid: produtoId,
                    tipo: modalType,
                    quantidade: qtdNum,
                    origem: origem,
                    data: nowIso,
                    last_updated: nowIso,
                    is_deleted: false
                }]);
            if (movErr) {
                console.warn('Aviso ao registrar histórico de movimentação:', movErr);
            }

            toast.success(`Movimentação de ${modalType} registrada com sucesso!`, { id: 'success' });
            setShowModal(false);
            setProdutoId('');
            setQuantidade('');
            fetchEstoque();

        } catch (err: unknown) {
            const parsedErr = err as Error | { message: string };
            console.error('Erro na transação:', err);
            toast.error(parsedErr.message || 'Falha ao processar movimentação.', { id: 'error' });
        }
    };

    const categoriasDisponiveis = Array.from(new Set(estoque.map(item => String(item.categoria || 'Insumo'))));

    const filteredEstoque = estoque.filter(item => {
        const matchesSearch = item.produto?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus =
            filterStatus === 'TODOS' ||
            (filterStatus === 'EM_ESTOQUE' && Number(item.quantidade) > 0) ||
            (filterStatus === 'FALTA' && Number(item.quantidade) <= 0);
        const matchesCategoria = filterCategoria === 'TODAS' || String(item.categoria || 'Insumo') === filterCategoria;
        return matchesSearch && matchesStatus && matchesCategoria;
    });

    const totalItens = estoque.length;
    const valorEstimado = estoque.reduce((acc, item) => acc + (Number(item.quantidade) * (Number(item.preco_venda) || 0)), 0);

    return (
        <div className="space-y-8 animate-fade-in pb-12">
            {/* HERO CABEÇALHO */}
            <div className="relative rounded-3xl overflow-hidden glass border border-[var(--color-border)] p-8">
                <div className="absolute top-0 right-0 w-96 h-96 bg-[var(--color-primary)]/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2"></div>
                
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-sm font-bold mb-4">
                            <Box className="w-4 h-4" /> Gestão de Ativos
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight mb-2">
                            Estoque e Insumos
                        </h1>
                        <p className="text-[var(--color-muted)] text-lg max-w-xl">
                            Controle de produtos, fertilizantes, defensivos e movimentações com rastreabilidade completa.
                        </p>
                    </div>
                    {!clientOverrideId && !isAgronomoMode && (
                        <div className="flex flex-col sm:flex-row gap-3">
                            <button 
                                onClick={() => { setModalType('SAIDA'); setShowModal(true); }}
                                className="px-6 py-3 rounded-xl flex items-center justify-center gap-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 font-bold transition-all"
                            >
                                <ArrowUpCircle className="w-5 h-5" />
                                Nova Saída
                            </button>
                            <button 
                                onClick={() => { setModalType('ENTRADA'); setShowModal(true); }}
                                className="px-6 py-3 rounded-xl flex items-center justify-center gap-2 bg-green-500 hover:bg-green-400 text-white font-bold shadow-lg shadow-green-500/20 transition-all"
                            >
                                <ArrowDownCircle className="w-5 h-5" />
                                Nova Entrada
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="glass-card p-6 flex items-center justify-between group">
                    <div>
                        <p className="text-[var(--color-muted)] font-bold text-sm uppercase tracking-wider mb-1">Total de Itens</p>
                        <h3 className="text-3xl font-black text-white">{totalItens}</h3>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-blue-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Layers className="w-7 h-7 text-blue-500" />
                    </div>
                </div>
                <div className="glass-card p-6 flex items-center justify-between group">
                    <div>
                        <p className="text-[var(--color-muted)] font-bold text-sm uppercase tracking-wider mb-1">Status do Estoque</p>
                        <h3 className="text-xl font-black text-green-400 flex items-center gap-2">
                            <Activity className="w-5 h-5" /> Saudável
                        </h3>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-green-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <RefreshCw className="w-7 h-7 text-green-500" />
                    </div>
                </div>
                {!isAgronomoMode && (
                    <div className="glass-card p-6 flex items-center justify-between group">
                        <div>
                            <p className="text-[var(--color-muted)] font-bold text-sm uppercase tracking-wider mb-1">Valor Estimado</p>
                            <h3 className="text-3xl font-black text-white">R$ {valorEstimado.toLocaleString('pt-BR')}</h3>
                        </div>
                        <div className="w-14 h-14 rounded-2xl bg-yellow-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                            <Tag className="w-7 h-7 text-yellow-500" />
                        </div>
                    </div>
                )}
            </div>

            {/* BARRA DE PESQUISA E FILTROS */}
            <div className="glass p-4 rounded-2xl flex flex-col gap-4 border border-[var(--color-border)]">
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                    <div className="relative w-full md:w-96">
                        <Search className="w-5 h-5 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
                        <input 
                            type="text" 
                            placeholder="Buscar produto por nome..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl pl-12 pr-4 py-3 focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none transition-all"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowFilters(prev => !prev)}
                        className={`w-full md:w-auto px-6 py-3 rounded-xl flex items-center justify-center gap-2 font-bold transition-all cursor-pointer ${
                            showFilters ? 'bg-[var(--color-primary)] text-white' : 'bg-white/5 hover:bg-white/10 text-white'
                        }`}
                    >
                        <Filter className="w-4 h-4" />
                        Filtros Avançados
                    </button>
                </div>

                {showFilters && (
                    <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-3">
                        <span className="text-xs font-bold uppercase text-[var(--color-muted)]">Status:</span>
                        {(['TODOS', 'EM_ESTOQUE', 'FALTA'] as const).map(st => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setFilterStatus(st)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    filterStatus === st ? 'bg-[var(--color-primary)] text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
                                }`}
                            >
                                {st === 'TODOS' ? 'Todos' : st === 'EM_ESTOQUE' ? 'Em Estoque' : 'Em Falta'}
                            </button>
                        ))}
                        {categoriasDisponiveis.length > 0 && (
                            <select
                                value={filterCategoria}
                                onChange={(e) => setFilterCategoria(e.target.value)}
                                className="ml-auto bg-[var(--color-background)] border border-[var(--color-border)] text-white text-xs font-bold rounded-lg px-3 py-1.5"
                            >
                                <option value="TODAS">Todas Categorias</option>
                                {categoriasDisponiveis.map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        )}
                    </div>
                )}
            </div>

            {/* GRID DENSO DE ESTOQUE */}
            {loading ? (
                <div className="glass-card p-16 flex flex-col items-center justify-center text-[var(--color-muted)]">
                    <div className="w-10 h-10 border-4 border-[var(--color-primary)]/30 border-t-[var(--color-primary)] rounded-full animate-spin mb-4"></div>
                    <p className="font-medium text-lg">Sincronizando inventário...</p>
                </div>
            ) : error ? (
                <div className="glass-card p-16 text-center text-[var(--color-muted)] flex flex-col items-center">
                    <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mb-6">
                        <span className="text-4xl">⚠️</span>
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2">Erro ao carregar estoque</h3>
                    <p className="text-lg max-w-md mx-auto mb-6">Não foi possível conectar com o banco de dados. Verifique sua conexão e tente novamente.</p>
                    <button onClick={fetchEstoque} className="px-6 py-3 bg-[var(--color-primary)] text-white rounded-xl font-bold">Tentar Novamente</button>
                </div>
            ) : filteredEstoque.length === 0 ? (
                <div className="glass-card p-16 text-center text-[var(--color-muted)] flex flex-col items-center">
                    <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-6">
                        <Box className="w-10 h-10 opacity-50" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2">Nenhum produto encontrado</h3>
                    <p className="text-lg max-w-md mx-auto">Cadastre uma nova entrada para começar a gerenciar seu estoque e acompanhar seu inventário.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filteredEstoque.map(item => (
                        <div key={item.uuid} className="glass-card p-6 flex flex-col group relative overflow-hidden hover:border-[var(--color-primary)]/50 transition-colors">
                            <div className="absolute -right-12 -top-12 w-32 h-32 bg-[var(--color-primary)]/10 rounded-full blur-3xl group-hover:bg-[var(--color-primary)]/20 transition-all"></div>
                            
                            <div className="flex justify-between items-start mb-6 relative z-10">
                                <div className="p-3 bg-gradient-to-br from-[var(--color-primary)]/20 to-[var(--color-primary)]/5 rounded-2xl text-[var(--color-primary)] border border-[var(--color-primary)]/10 shadow-inner">
                                    <Package className="w-6 h-6" />
                                </div>
                                <span className={`text-xs font-black tracking-wider px-3 py-1 rounded-full ${Number(item.quantidade) > 0 ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                                    {Number(item.quantidade) > 0 ? 'EM ESTOQUE' : 'FALTA'}
                                </span>
                            </div>
                            
                            <div className="relative z-10">
                                <h3 className="text-2xl font-black text-white mb-1 truncate" title={String(item.produto)}>{item.produto}</h3>
                                <p className="text-sm font-medium text-[var(--color-primary)] mb-6">{item.categoria}</p>
                            </div>
                            
                            <div className="mt-auto flex items-end justify-between border-t border-[var(--color-border)] pt-5 relative z-10">
                                <div>
                                    <p className="text-xs text-[var(--color-muted)] font-bold uppercase tracking-wider mb-1">Saldo Atual</p>
                                    <div className="flex items-baseline gap-1">
                                        <p className="text-4xl font-black text-white">{Number(item.quantidade).toLocaleString('pt-BR')}</p>
                                        <span className="text-sm font-bold text-[var(--color-muted)]">{item.unidade}</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs text-[var(--color-muted)] font-bold uppercase tracking-wider mb-1">Atualizado</p>
                                    <p className="text-sm font-medium text-white">{new Date(item.last_updated as string).toLocaleDateString()}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* MODAL DE ENTRADA/SAÍDA */}
            <DraggableModal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                title={
                    <h2 className="text-2xl font-black text-white flex items-center gap-3">
                        {modalType === 'ENTRADA' ? <ArrowDownCircle className="text-green-500 w-8 h-8" /> : <ArrowUpCircle className="text-red-500 w-8 h-8" />}
                        {modalType === 'ENTRADA' ? 'Nova Entrada de Produto' : 'Nova Saída de Produto'}
                    </h2>
                }
            >
                <div className={`h-2 w-full absolute top-0 left-0 right-0 ${modalType === 'ENTRADA' ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <div className="p-6 overflow-y-auto mt-2 custom-scrollbar">
                            <form id="estoqueForm" onSubmit={handleTransaction} noValidate className="space-y-5">
                                <div>
                                    <label className="block text-sm font-bold text-[var(--color-muted)] mb-2 uppercase tracking-wider">Produto</label>
                                    <div className="relative">
                                        <SearchableSelect 
                                            value={produtoId}
                                            onChange={(val) => setProdutoId(val)}
                                            options={produtos.map(p => ({
                                                label: `${p.nome} (${p.unidade_medida || p.unidade || 'UN'})`,
                                                value: String(p.uuid || p.id)
                                            }))}
                                            allowCustom={false}
                                            placeholder="Selecione do Catálogo..."
                                        />
                                        <div className="text-right mt-1">
                                            <a href="#/dashboard/cliente/cadastro" className="text-xs text-[var(--color-primary)] hover:underline opacity-80">+ Novo Produto no Catálogo</a>
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-5">
                                    <div>
                                        <label className="block text-sm font-bold text-[var(--color-muted)] mb-2 uppercase tracking-wider">Quantidade</label>
                                        <input 
                                            type="number" 
                                            required
                                            step="0.01"
                                            value={quantidade}
                                            onChange={(e) => setQuantidade(e.target.value)}
                                            className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white text-lg rounded-xl px-4 py-3 focus:ring-2 focus:ring-[var(--color-primary)] outline-none transition-all"
                                            placeholder="0.00"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-[var(--color-muted)] mb-2 uppercase tracking-wider">Origem/Destino</label>
                                        <SearchableSelect 
                                            value={origem}
                                            onChange={(val) => setOrigem(val)}
                                            options={modalType === 'ENTRADA' ? [
                                                { label: 'Compra Direta', value: 'COMPRA' },
                                                { label: 'Devolução do Campo', value: 'DEVOLUÇÃO' },
                                                { label: 'Ajuste de Inventário', value: 'AJUSTE' }
                                            ] : [
                                                { label: 'Aplicação no Talhão', value: 'APLICAÇÃO' },
                                                { label: 'Venda', value: 'VENDA' },
                                                { label: 'Perda/Descarte', value: 'PERDA' },
                                                { label: 'Ajuste de Inventário', value: 'AJUSTE' }
                                            ]}
                                            allowCustom={false}
                                            placeholder="Selecione a origem/destino"
                                        />
                                    </div>
                                </div>
                            </form>
                        </div>

                        <div className="p-6 border-t border-[var(--color-border)] bg-white/[0.02] flex gap-3">
                            <button 
                                type="button"
                                onClick={() => setShowModal(false)}
                                className="flex-1 py-3.5 rounded-xl font-bold text-[var(--color-muted)] hover:text-white hover:bg-white/5 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button 
                                type="submit"
                                form="estoqueForm"
                                className={`flex-1 py-3.5 font-black rounded-xl text-white shadow-lg transition-transform active:scale-95 ${modalType === 'ENTRADA' ? 'bg-green-600 hover:bg-green-500 shadow-green-500/20' : 'bg-red-600 hover:bg-red-500 shadow-red-500/20'}`}
                            >
                                Confirmar {modalType === 'ENTRADA' ? 'Entrada' : 'Saída'}
                            </button>
                        </div>
            </DraggableModal>
        </div>
    );
}
