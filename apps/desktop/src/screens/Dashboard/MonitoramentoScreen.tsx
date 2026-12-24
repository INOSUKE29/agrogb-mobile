import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { 
    Activity, 
    Plus, 
    Search, 
    Bug, 
    AlertTriangle, 
    CheckCircle2,
    Loader2,
    MapPin,
    Camera
} from 'lucide-react';
import SearchableSelect from '../../components/common/SearchableSelect';

interface MonitoramentoMidia {
    caminho_arquivo: string;
    tipo: string;
}

interface Monitoramento {
    uuid: string;
    criado_em: string;
    tipo: string;
    observacao_usuario: string;
    nivel_confianca: string;
    status: string;
    geoloc?: string;
    v2_monitoramentos_midia?: MonitoramentoMidia[];
}

export default function MonitoramentoScreen() {
    const { user, role, clientOverrideId } = useAuth();
    const [registros, setRegistros] = useState<Monitoramento[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    // Form Mock
    const [form, setForm] = useState({
        tipo: 'PRAGA',
        nivel_confianca: 'TÉCNICO',
        observacao_usuario: '',
    });

    const fetchRegistros = async () => {
        setLoading(true);
        try {
            const isAgro = String(role || '').toUpperCase() === 'AGRONOMO';
            const targetUserId = clientOverrideId || (isAgro ? null : user?.id || null);
            let monQuery = supabase
                .from('v2_monitoramentos')
                .select(`
                    *,
                    v2_monitoramentos_midia ( caminho_arquivo, tipo )
                `)
                .not('status', 'in', '("COLHEITA","CONGELAMENTO","DESCARTE","ANOTACAO")')
                .or('is_deleted.is.null,is_deleted.eq.0')
                .order('criado_em', { ascending: false });
            if (targetUserId) {
                monQuery = monQuery.eq('user_id', targetUserId);
            }
            const { data, error } = await monQuery;

            if (error) {
                console.log('Tabela v2_monitoramentos pode não existir ainda:', error);
                setRegistros([]);
            } else {
                const rows = (data || []) as Monitoramento[];
                const extractPrivatePath = (rawPath: string) => {
                    const trimmed = String(rawPath || '').trim();
                    const prefix = 'storage://midias_monitoramento/';
                    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length);
                    const legacyMarker = '/object/public/midias_monitoramento/';
                    const idx = trimmed.indexOf(legacyMarker);
                    return idx !== -1 ? trimmed.slice(idx + legacyMarker.length) : null;
                };

                const hydrated = await Promise.all(
                    rows.map(async (reg) => {
                        if (!reg.v2_monitoramentos_midia?.length) return reg;
                        const resolvedMedia = await Promise.all(
                            reg.v2_monitoramentos_midia.map(async (m) => {
                                const storagePath = extractPrivatePath(m.caminho_arquivo);
                                if (!storagePath) return m;
                                const { data: signed } = await supabase.storage
                                    .from('midias_monitoramento')
                                    .createSignedUrl(storagePath, 3600);
                                return signed?.signedUrl ? { ...m, caminho_arquivo: signed.signedUrl } : m;
                            })
                        );
                        return { ...reg, v2_monitoramentos_midia: resolvedMedia };
                    })
                );
                setRegistros(hydrated);
            }
        } catch (error) {
            console.error('Erro:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRegistros();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clientOverrideId, user?.id, role]);

    const openModal = () => {
        setForm({
            tipo: 'PRAGA',
            nivel_confianca: 'TÉCNICO',
            observacao_usuario: '',
        });
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.observacao_usuario.trim()) {
            toast.error('Descreva o laudo ou observação de campo.');
            return;
        }
        setSaving(true);

        try {
            const { data: userData } = await supabase.auth.getUser();
            const userId = userData.user?.id;
            if (!userId) {
                toast.error('Sessão expirada. Faça login novamente.');
                return;
            }

            const nowIso = new Date().toISOString();
            const payload = {
                uuid: crypto.randomUUID(),
                user_id: userId,
                usuario_id: userId,
                data: nowIso,
                criado_em: nowIso,
                last_updated: nowIso,
                nivel_confianca: form.nivel_confianca,
                observacao_usuario: `[${form.tipo}] ${form.observacao_usuario.trim()}`,
                status: 'ABERTO',
                geoloc: null,
                is_deleted: 0,
            };

            const { error } = await supabase.from('v2_monitoramentos').insert([payload]);
            if (error) {
                console.error('Erro ao salvar monitoramento:', error);
                toast.error(error.message || 'Erro ao salvar monitoramento.');
                return;
            }
            toast.success('Monitoramento registrado com sucesso!');
            setIsModalOpen(false);
            fetchRegistros();
        } catch (error) {
            console.error(error);
            toast.error('Falha ao salvar monitoramento.');
        } finally {
            setSaving(false);
        }
    };

    const parseTipo = (r: Monitoramento): string => {
        if (r.tipo) return r.tipo;
        const match = /^\[(PRAGA|DOENÇA|DANINHA)\]\s*/i.exec(r.observacao_usuario || '');
        return match ? match[1].toUpperCase() : 'CAMPO';
    };

    const parseObs = (r: Monitoramento): string => {
        return (r.observacao_usuario || '').replace(/^\[(PRAGA|DOENÇA|DANINHA)\]\s*/i, '');
    };

    const filtered = registros.filter(r => 
        (r.observacao_usuario?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
        parseTipo(r).toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="animate-fade-in pb-12 max-w-7xl mx-auto">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4 border-b border-[var(--color-border)] pb-6 pt-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
                        <Activity className="w-8 h-8 text-orange-500" />
                        Monitoramento V2 (Galeria de Campo)
                    </h1>
                    <p className="text-[var(--color-muted)] font-medium mt-1">
                        Laudos agronômicos e fotos de pragas diretamente do aplicativo móvel.
                    </p>
                </div>
                
                {!clientOverrideId && (
                <button 
                    onClick={openModal}
                    className="flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl shadow-lg shadow-orange-500/20 transition-all"
                >
                    <Plus className="w-5 h-5" />
                    Simular Check-in
                </button>
                )}
            </div>

            <div className="glass p-4 rounded-2xl mb-8 flex items-center">
                <div className="relative w-full max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-muted)]" />
                    <input 
                        type="text" 
                        placeholder="Buscar por observação ou praga..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-[var(--color-background)]/50 border border-[var(--color-border)] rounded-xl py-2.5 pl-10 pr-4 text-white placeholder-[var(--color-muted)] focus:outline-none focus:border-orange-500 transition-all"
                    />
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-20 text-[var(--color-muted)]">
                    <Loader2 className="w-10 h-10 animate-spin mb-4 text-orange-500" />
                    <p className="font-bold">Sincronizando com o campo...</p>
                </div>
            ) : filtered.length === 0 ? (
                <div className="glass p-12 rounded-3xl flex flex-col items-center justify-center text-[var(--color-muted)] border border-[var(--color-border)]">
                    <CheckCircle2 className="w-16 h-16 mb-4 text-green-500/50" />
                    <p className="font-bold text-white text-xl mb-2">Área Limpa!</p>
                    <p className="text-sm">Nenhum registro de praga ou doença foi enviado pelo aplicativo.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filtered.map((r, index) => (
                        <div key={r.uuid || index} className="glass rounded-3xl border border-[var(--color-border)] overflow-hidden group hover:-translate-y-1 transition-all flex flex-col">
                            {/* Galeria de Fotos */}
                            {r.v2_monitoramentos_midia && r.v2_monitoramentos_midia.length > 0 ? (
                                <div className="h-48 w-full bg-black/40 relative overflow-hidden">
                                    <img 
                                        src={r.v2_monitoramentos_midia[0].caminho_arquivo} 
                                        alt="Evidência de campo" 
                                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                                    />
                                    <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10 flex items-center gap-1.5">
                                        <Camera className="w-3.5 h-3.5 text-white" />
                                        <span className="text-xs text-white font-bold">{r.v2_monitoramentos_midia.length}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-24 w-full bg-gradient-to-br from-[#1E1E1E] to-black relative overflow-hidden flex items-center justify-center border-b border-[var(--color-border)]">
                                    <span className="text-[var(--color-muted)] text-sm flex items-center gap-2">
                                        <Camera className="w-4 h-4" /> Sem foto anexada
                                    </span>
                                </div>
                            )}

                            <div className="p-6 flex-1 flex flex-col justify-between">
                                <div>
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${parseTipo(r) === 'PRAGA' ? 'bg-orange-500/20 text-orange-400' : 'bg-red-500/20 text-red-400'}`}>
                                                {parseTipo(r) === 'PRAGA' ? <Bug className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                                            </div>
                                            <div>
                                                <h3 className="text-xl font-black text-white leading-tight">{parseTipo(r)}</h3>
                                                <p className="text-xs text-[var(--color-muted)] mt-1">{new Date(r.criado_em).toLocaleDateString('pt-BR')} às {new Date(r.criado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'})}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4 mb-4">
                                        <div>
                                            <p className="text-xs text-[var(--color-muted)] font-bold uppercase tracking-wider mb-1">Laudo / Observações</p>
                                            <p className="text-white text-sm line-clamp-3">{parseObs(r) || 'Nenhum detalhe informado.'}</p>
                                        </div>
                                        {r.geoloc && (
                                            <div className="flex items-center gap-1.5 text-xs text-blue-400 font-bold bg-blue-500/10 self-start px-2 py-1 rounded border border-blue-500/20 w-fit">
                                                <MapPin className="w-3.5 h-3.5" />
                                                GPS: {r.geoloc}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                
                                <div className="mt-4 pt-4 border-t border-[var(--color-border)] flex justify-between items-center">
                                    <span className="text-xs text-[var(--color-muted)] font-bold uppercase">Status / Confiança:</span>
                                    <span className="text-xs font-bold px-3 py-1 rounded-lg border bg-green-500/20 text-green-400 border-green-500/30">
                                        {r.status} - {r.nivel_confianca}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* MODAL */}
            {isModalOpen && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
                    <div className="bg-[#0D1B2A] border border-white/15 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
                        <div className="p-6 border-b border-[var(--color-border)] bg-white/5">
                            <h2 className="text-xl font-bold text-white flex items-center gap-2">
                                <Activity className="w-5 h-5 text-orange-500" />
                                Registrar Monitoramento V2
                            </h2>
                        </div>
                        
                        <div className="p-6">
                            <form id="monitoramentoForm" onSubmit={handleSave} className="flex flex-col gap-5">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-bold text-[var(--color-muted)] mb-2">Tipo *</label>
                                        <SearchableSelect
                                            value={form.tipo}
                                            onChange={(val) => setForm({...form, tipo: val})}
                                            options={[
                                                { label: 'Praga (Insetos)', value: 'PRAGA' },
                                                { label: 'Doença (Fungo/Vírus)', value: 'DOENÇA' },
                                                { label: 'Erva Daninha', value: 'DANINHA' }
                                            ]}
                                            allowCustom={false}
                                            placeholder="Selecione o Tipo"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-[var(--color-muted)] mb-2">Confiança *</label>
                                        <SearchableSelect
                                            value={form.nivel_confianca}
                                            onChange={(val) => setForm({...form, nivel_confianca: val})}
                                            options={[
                                                { label: 'Informativo', value: 'INFORMATIVO' },
                                                { label: 'Técnico', value: 'TÉCNICO' },
                                                { label: 'Validado', value: 'VALIDADO' }
                                            ]}
                                            allowCustom={false}
                                            placeholder="Confiança"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-bold text-[var(--color-muted)] mb-2">Observações (Laudo)</label>
                                    <textarea 
                                        rows={4}
                                        value={form.observacao_usuario}
                                        onChange={(e) => setForm({...form, observacao_usuario: e.target.value})}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl focus:ring-2 focus:ring-orange-500 p-3 resize-none"
                                        placeholder="Ex: Identificado foco de ferrugem asiática..."
                                    />
                                </div>
                            </form>
                        </div>

                        <div className="p-6 border-t border-[var(--color-border)] flex justify-end gap-3 bg-white/5">
                            <button 
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-6 py-3 rounded-xl font-bold text-[var(--color-muted)] hover:text-white hover:bg-white/10 transition-all"
                            >
                                Cancelar
                            </button>
                            <button 
                                type="submit"
                                form="monitoramentoForm"
                                disabled={saving}
                                className="px-6 py-3 rounded-xl font-bold text-white bg-orange-600 hover:bg-orange-500 transition-all flex items-center gap-2"
                            >
                                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                                Salvar V2
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
