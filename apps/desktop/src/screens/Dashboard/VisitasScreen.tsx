import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Plus, Clock, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabase';
import { sendNotification } from '../../services/NotificationWriterService';

interface LinkedClientOption {
    id: string;
    nome: string;
    fazenda: string;
}

interface VisitaItem {
    id: string;
    uuid?: string | null;
    agronomist_id?: string | null;
    client_id?: string | null;
    client_name?: string | null;
    farm_name?: string | null;
    visit_date: string;
    visit_time?: string | null;
    reason?: string | null;
    notes?: string | null;
    status?: string | null;
}

export default function VisitasScreen() {
    const [loading, setLoading] = useState(true);
    const [visitas, setVisitas] = useState<VisitaItem[]>([]);
    const [clients, setClients] = useState<LinkedClientOption[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);

    // Formulário de visita
    const [clienteId, setClienteId] = useState('');
    const [dataVisita, setDataVisita] = useState('');
    const [horaVisita, setHoraVisita] = useState('09:00');
    const [observacoes, setObservacoes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const loadVisitas = useCallback(async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: linkRows } = await supabase
                .from('agronomist_client_links')
                .select('client_id, status')
                .eq('agronomist_id', user.id);

            const linkedIds = (linkRows || [])
                .filter((r: { client_id?: string; status?: string }) => String(r.status || '').toUpperCase() === 'ACTIVE' && r.client_id)
                .map((r: { client_id: string }) => String(r.client_id));

            if (linkedIds.length > 0) {
                const { data: profs } = await supabase
                    .from('profiles')
                    .select('id, nome_completo, full_name, propriedade_nome')
                    .in('id', linkedIds);
                setClients((profs || []).map((p: { id: string; nome_completo?: string; full_name?: string; propriedade_nome?: string }) => ({
                    id: String(p.id),
                    nome: p.nome_completo || p.full_name || 'Produtor',
                    fazenda: p.propriedade_nome || 'Propriedade',
                })));
            } else {
                setClients([]);
            }

            const { data, error } = await supabase
                .from('technical_visits')
                .select('*')
                .eq('agronomist_id', user.id)
                .order('visit_date', { ascending: false });

            if (!error && Array.isArray(data)) {
                setVisitas(data as VisitaItem[]);
            } else {
                setVisitas([]);
            }
        } catch (error) {
            console.error('Erro ao carregar visitas', error);
            setVisitas([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadVisitas();
    }, [loadVisitas]);

    const handleAgendar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!dataVisita) {
            toast.error('Informe a data da visita.');
            return;
        }
        setSubmitting(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const chosenClient = clients.find((c) => c.id === clienteId);
            const visitUuid = crypto.randomUUID();
            const basePayload = {
                agronomist_id: user.id,
                client_id: clienteId || null,
                visit_date: dataVisita,
                reason: observacoes.trim() || 'Visita técnica de campo',
                status: 'PENDENTE',
                source_platform: 'desktop',
            };

            const { error } = await supabase.from('technical_visits').insert({
                ...basePayload,
                uuid: visitUuid,
                visit_time: horaVisita || null,
                client_name: chosenClient?.nome || null,
                farm_name: chosenClient?.fazenda || null,
                notes: observacoes.trim() || null,
            });

            if (error) {
                // Fallback antes da migration adicionar colunas opcionais
                const fallback = await supabase.from('technical_visits').insert(basePayload);
                if (fallback.error) throw fallback.error;
            }

            if (clienteId) {
                await sendNotification({
                    recipientId: clienteId,
                    senderId: user.id,
                    title: 'Visita técnica agendada',
                    message: `Visita marcada para ${dataVisita}${horaVisita ? ` às ${horaVisita}` : ''}${observacoes.trim() ? ` — ${observacoes.trim()}` : ''}.`,
                    type: 'info',
                    category: 'VISIT',
                    referenceId: visitUuid,
                    link: 'NotificacoesAlertas',
                });
            }

            toast.success('Visita agendada com sucesso!');
            setIsModalOpen(false);
            setClienteId('');
            setDataVisita('');
            setHoraVisita('09:00');
            setObservacoes('');
            await loadVisitas();
        } catch (error: unknown) {
            const err = error as { message?: string };
            toast.error(err?.message || 'Erro ao agendar visita.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleConcluir = async (id: string) => {
        try {
            const { error } = await supabase
                .from('technical_visits')
                .update({ status: 'CONCLUIDA', last_updated: new Date().toISOString() })
                .eq('id', id);
            if (error) throw error;
            toast.success('Visita concluída!');
            await loadVisitas();
        } catch {
            toast.error('Não foi possível atualizar a visita.');
        }
    };

    return (
        <div className="space-y-6 animate-fade-in pb-12">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-black text-white flex items-center gap-3">
                        <Calendar className="w-7 h-7 text-[var(--color-primary)]" />
                        Agenda de Visitas Técnicas
                    </h1>
                    <p className="text-[var(--color-muted)] text-sm mt-1">
                        Sincronizada com a tabela technical_visits do aplicativo móvel.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="px-5 py-2.5 rounded-xl bg-[var(--color-primary)] hover:opacity-90 text-white font-bold flex items-center gap-2 cursor-pointer"
                >
                    <Plus className="w-5 h-5" />
                    Agendar Visita
                </button>
            </div>

            {loading ? (
                <div className="premium-card p-12 text-center text-[var(--color-muted)]">
                    Carregando visitas...
                </div>
            ) : visitas.length === 0 ? (
                <div className="premium-card p-12 text-center text-[var(--color-muted)]">
                    <Calendar className="w-10 h-10 mx-auto mb-3 opacity-50" />
                    <p className="font-bold text-white text-lg">Nenhuma visita agendada</p>
                    <p className="text-sm mt-1">Clique em &quot;Agendar Visita&quot; para registrar uma visita técnica.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visitas.map((v) => {
                        const isDone = String(v.status || '').toUpperCase() === 'CONCLUIDA';
                        const clientLabel = v.client_name || clients.find((c) => c.id === v.client_id)?.nome || 'Produtor vinculado';
                        return (
                            <div key={v.id} className="premium-card p-5 flex items-start justify-between gap-4">
                                <div>
                                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider mb-1">
                                        <span className={isDone ? 'text-emerald-400' : 'text-amber-400'}>
                                            {isDone ? 'CONCLUÍDA' : 'PENDENTE'}
                                        </span>
                                        <span className="text-[var(--color-muted)]">•</span>
                                        <span className="text-[var(--color-muted)] flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" />
                                            {String(v.visit_date || '').slice(0, 10)}
                                            {v.visit_time ? ` ${v.visit_time}` : ''}
                                        </span>
                                    </div>
                                    <h3 className="text-lg font-black text-white">{clientLabel}</h3>
                                    {v.farm_name ? (
                                        <p className="text-xs text-[var(--color-muted)]">{v.farm_name}</p>
                                    ) : null}
                                    {(v.notes || v.reason) ? (
                                        <p className="text-sm text-gray-300 mt-2">{v.notes || v.reason}</p>
                                    ) : null}
                                </div>
                                {!isDone && (
                                    <button
                                        type="button"
                                        onClick={() => handleConcluir(v.id)}
                                        className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                                        title="Marcar como concluída"
                                    >
                                        <CheckCircle2 className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {isModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                    <div className="premium-card w-full max-w-md p-6">
                        <h2 className="text-xl font-black text-white mb-4">Agendar Visita Técnica</h2>
                        <form onSubmit={handleAgendar} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold uppercase text-[var(--color-muted)] mb-1">
                                    Cliente Vinculado
                                </label>
                                <select
                                    value={clienteId}
                                    onChange={(e) => setClienteId(e.target.value)}
                                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl px-3 py-2.5 text-sm"
                                >
                                    <option value="">Selecione um produtor (opcional)</option>
                                    {clients.map((cli) => (
                                        <option key={cli.id} value={cli.id}>
                                            {cli.nome} — {cli.fazenda}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase text-[var(--color-muted)] mb-1">
                                        Data *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={dataVisita}
                                        onChange={(e) => setDataVisita(e.target.value)}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl px-3 py-2.5 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase text-[var(--color-muted)] mb-1">
                                        Horário
                                    </label>
                                    <input
                                        type="time"
                                        value={horaVisita}
                                        onChange={(e) => setHoraVisita(e.target.value)}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl px-3 py-2.5 text-sm"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold uppercase text-[var(--color-muted)] mb-1">
                                    Pauta / Observações
                                </label>
                                <textarea
                                    rows={3}
                                    value={observacoes}
                                    onChange={(e) => setObservacoes(e.target.value)}
                                    placeholder="Vistoria de floração, checar armadilhas..."
                                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-white rounded-xl px-3 py-2.5 text-sm"
                                />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 py-2.5 rounded-xl bg-white/5 text-gray-300 font-bold cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="flex-1 py-2.5 rounded-xl bg-[var(--color-primary)] text-white font-bold cursor-pointer disabled:opacity-60"
                                >
                                    {submitting ? 'Salvando...' : 'Confirmar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
