import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Clock,
    DollarSign,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useBreadcrumbs } from '../../contexts/BreadcrumbContext';
import {
    formatUpperInput,
    isValidCpfCnpj,
    maskCpfCnpj,
    normalizeUpperText,
    translateFriendlyError,
} from '../../utils/formStandard';

type DiariaStatus = 'PRESENTE' | 'MEIA_DIARIA' | 'FALTA' | 'PAGO';

interface EquipeMember {
    uuid: string;
    nome: string;
    cargo: string;
    documento?: string | null;
    status?: string | null;
    setor_talhao?: string | null;
    valor_diaria_padrao?: number | null;
}

interface EquipeDiaria {
    uuid: string;
    equipe_uuid: string;
    colaborador_nome: string;
    setor_talhao?: string | null;
    data_trabalho: string;
    hora_entrada?: string | null;
    horas_extras: number;
    valor_diaria: number;
    valor_horas_extras: number;
    valor_total: number;
    status: DiariaStatus;
    financeiro_lancado: boolean;
    observacao?: string | null;
}

const CARGOS_OPTIONS = [
    'OPERADOR',
    'COLHEITA',
    'IRRIGAÇÃO',
    'CAPATAZ',
    'GERENTE',
    'DIARISTA',
];

const STATUS_META: Record<DiariaStatus, { label: string; className: string }> = {
    PRESENTE: {
        label: 'Presente',
        className: 'bg-[var(--primary)]/15 text-[var(--accent)] border border-[var(--primary)]/30',
    },
    MEIA_DIARIA: {
        label: 'Meia diária',
        className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30',
    },
    FALTA: {
        label: 'Falta',
        className: 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30',
    },
    PAGO: {
        label: 'Pago',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
    },
};

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    }).format(Number.isFinite(value) ? value : 0);
}

function formatDateBR(isoDate: string): string {
    if (!isoDate) return '-';
    const datePart = isoDate.split('T')[0];
    const parts = datePart.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getTodayISO(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getCurrentMonthISO(): string {
    return getTodayISO().slice(0, 7);
}

function getMonthRange(monthISO: string): { start: string; end: string; label: string } {
    const [yStr, mStr] = monthISO.split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = Number(mStr) || new Date().getMonth() + 1;
    const lastDay = new Date(y, m, 0).getDate();
    const paddedM = String(m).padStart(2, '0');
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    return {
        start: `${y}-${paddedM}-01`,
        end: `${y}-${paddedM}-${String(lastDay).padStart(2, '0')}`,
        label: `${monthNames[m - 1] || paddedM}/${y}`,
    };
}

function computeTotal(status: DiariaStatus, valorDiaria: number, valorExtras: number): number {
    const base = Number.isFinite(valorDiaria) && valorDiaria >= 0 ? valorDiaria : 0;
    const extra = Number.isFinite(valorExtras) && valorExtras >= 0 ? valorExtras : 0;
    if (status === 'FALTA') return 0;
    if (status === 'MEIA_DIARIA') return Number((base / 2 + extra).toFixed(2));
    return Number((base + extra).toFixed(2));
}

function isMissingRelationError(err: { code?: string; message?: string } | null | undefined): boolean {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
}

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return code === '42703' || code === 'PGRST204' || msg.includes('column');
}

export default function EquipeDiariasScreen() {
    const { user } = useAuth();
    const { setTitle, setBreadcrumbs } = useBreadcrumbs();

    const [activeTab, setActiveTab] = useState<'diarias' | 'equipe'>('diarias');
    const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthISO());
    const [searchTerm, setSearchTerm] = useState('');

    const [equipe, setEquipe] = useState<EquipeMember[]>([]);
    const [diarias, setDiarias] = useState<EquipeDiaria[]>([]);
    const [loading, setLoading] = useState(true);
    const [migrationPending, setMigrationPending] = useState(false);

    // Modal Colaborador
    const [memberModalOpen, setMemberModalOpen] = useState(false);
    const [editingMember, setEditingMember] = useState<EquipeMember | null>(null);
    const [memberNome, setMemberNome] = useState('');
    const [memberCargo, setMemberCargo] = useState('OPERADOR');
    const [memberDoc, setMemberDoc] = useState('');
    const [memberSetor, setMemberSetor] = useState('');
    const [memberDiariaPadrao, setMemberDiariaPadrao] = useState('');
    const [memberError, setMemberError] = useState('');
    const [savingMember, setSavingMember] = useState(false);

    // Modal Diária
    const [diariaModalOpen, setDiariaModalOpen] = useState(false);
    const [editingDiaria, setEditingDiaria] = useState<EquipeDiaria | null>(null);
    const [diariaEquipeUuid, setDiariaEquipeUuid] = useState('');
    const [diariaSetor, setDiariaSetor] = useState('');
    const [diariaData, setDiariaData] = useState(getTodayISO());
    const [diariaEntrada, setDiariaEntrada] = useState('07:00');
    const [diariaStatus, setDiariaStatus] = useState<DiariaStatus>('PRESENTE');
    const [diariaValor, setDiariaValor] = useState('');
    const [diariaHorasExtras, setDiariaHorasExtras] = useState('0');
    const [diariaValorExtras, setDiariaValorExtras] = useState('0');
    const [diariaObs, setDiariaObs] = useState('');
    const [diariaError, setDiariaError] = useState('');
    const [savingDiaria, setSavingDiaria] = useState(false);

    const [payingUuid, setPayingUuid] = useState<string | null>(null);

    const monthRange = useMemo(() => getMonthRange(selectedMonth), [selectedMonth]);
    const todayISO = getTodayISO();

    useEffect(() => {
        setTitle('Equipe e Diárias');
        setBreadcrumbs([
            { label: 'Operacional', path: '/dashboard/cliente' },
            { label: 'Equipe e Diárias' },
        ]);
        return () => {
            setTitle('');
            setBreadcrumbs([]);
        };
    }, [setTitle, setBreadcrumbs]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // 1. Equipe (sempre disponível)
            const { data: eqData, error: eqErr } = await supabase
                .from('equipes')
                .select('*')
                .eq('is_deleted', 0)
                .order('nome', { ascending: true });

            if (eqErr) {
                toast.error(translateFriendlyError(eqErr));
                setEquipe([]);
            } else {
                setEquipe((eqData as EquipeMember[]) || []);
            }

            // 2. Diárias da competência selecionada
            const { data: diData, error: diErr } = await supabase
                .from('equipe_diarias')
                .select('*')
                .eq('is_deleted', 0)
                .gte('data_trabalho', monthRange.start)
                .lte('data_trabalho', monthRange.end)
                .order('data_trabalho', { ascending: false });

            if (diErr) {
                if (isMissingRelationError(diErr)) {
                    setMigrationPending(true);
                } else {
                    toast.error(translateFriendlyError(diErr));
                }
                setDiarias([]);
            } else {
                setMigrationPending(false);
                setDiarias((diData as EquipeDiaria[]) || []);
            }
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setLoading(false);
        }
    }, [monthRange.start, monthRange.end]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const activeEquipe = useMemo(
        () => equipe.filter((m) => (m.status || 'ATIVO').toUpperCase() !== 'INATIVO'),
        [equipe]
    );

    const equipeByUuid = useMemo(() => {
        const map = new Map<string, EquipeMember>();
        equipe.forEach((m) => map.set(m.uuid, m));
        return map;
    }, [equipe]);

    // KPIs reais da competência
    const kpis = useMemo(() => {
        const todayPresentIds = new Set(
            diarias
                .filter((d) => d.data_trabalho === todayISO && d.status !== 'FALTA')
                .map((d) => d.equipe_uuid)
        );
        const totalFolha = diarias.reduce((acc, d) => acc + Number(d.valor_total || 0), 0);
        const totalDiariasCount = diarias.filter((d) => d.status !== 'FALTA').length;
        const totalHorasExtras = diarias.reduce((acc, d) => acc + Number(d.horas_extras || 0), 0);
        const totalValorExtras = diarias.reduce(
            (acc, d) => acc + (d.status === 'FALTA' ? 0 : Number(d.valor_horas_extras || 0)),
            0
        );
        return {
            presentesHoje: todayPresentIds.size,
            totalEquipeAtiva: activeEquipe.length,
            totalFolha,
            totalDiariasCount,
            totalHorasExtras,
            totalValorExtras,
        };
    }, [diarias, activeEquipe.length, todayISO]);

    const filteredDiarias = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return diarias;
        return diarias.filter((d) => {
            const member = equipeByUuid.get(d.equipe_uuid);
            const hay = `${d.colaborador_nome} ${member?.cargo || ''} ${d.setor_talhao || ''} ${d.observacao || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [diarias, searchTerm, equipeByUuid]);

    const filteredEquipe = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return equipe;
        return equipe.filter((m) =>
            `${m.nome} ${m.cargo} ${m.setor_talhao || ''} ${m.documento || ''}`.toLowerCase().includes(q)
        );
    }, [equipe, searchTerm]);

    // ── Handlers: Colaborador ──
    const openNewMemberModal = () => {
        setEditingMember(null);
        setMemberNome('');
        setMemberCargo('OPERADOR');
        setMemberDoc('');
        setMemberSetor('');
        setMemberDiariaPadrao('');
        setMemberError('');
        setMemberModalOpen(true);
    };

    const openEditMemberModal = (m: EquipeMember) => {
        setEditingMember(m);
        setMemberNome(m.nome || '');
        setMemberCargo(m.cargo || 'OPERADOR');
        setMemberDoc(maskCpfCnpj(m.documento || ''));
        setMemberSetor(m.setor_talhao || '');
        setMemberDiariaPadrao(
            m.valor_diaria_padrao !== null && m.valor_diaria_padrao !== undefined
                ? String(m.valor_diaria_padrao)
                : ''
        );
        setMemberError('');
        setMemberModalOpen(true);
    };

    const handleSaveMember = async (e: React.FormEvent) => {
        e.preventDefault();
        setMemberError('');

        const cleanNome = normalizeUpperText(memberNome);
        if (cleanNome.length < 3) {
            setMemberError('Informe o nome completo do colaborador (mínimo 3 letras).');
            return;
        }
        const cleanDoc = memberDoc.trim();
        if (cleanDoc && !isValidCpfCnpj(cleanDoc)) {
            setMemberError('CPF ou CNPJ inválido.');
            return;
        }
        const diariaNum = memberDiariaPadrao.trim()
            ? Number(memberDiariaPadrao.replace(',', '.'))
            : 0;
        if (!Number.isFinite(diariaNum) || diariaNum < 0) {
            setMemberError('Informe um valor de diária válido (zero ou positivo).');
            return;
        }

        const basePayload = {
            nome: cleanNome,
            cargo: normalizeUpperText(memberCargo) || 'OPERADOR',
            documento: cleanDoc ? maskCpfCnpj(cleanDoc) : null,
            status: 'ATIVO',
            last_updated: new Date().toISOString(),
        };

        const fullPayload = {
            ...basePayload,
            setor_talhao: normalizeUpperText(memberSetor) || null,
            valor_diaria_padrao: diariaNum,
        };

        setSavingMember(true);
        try {
            if (editingMember) {
                let { error } = await supabase
                    .from('equipes')
                    .update(fullPayload)
                    .eq('uuid', editingMember.uuid);

                if (error && isMissingColumnError(error)) {
                    const fallback = await supabase
                        .from('equipes')
                        .update(basePayload)
                        .eq('uuid', editingMember.uuid);
                    error = fallback.error;
                    if (!error) {
                        toast('Colaborador salvo (aplique a migration para salvar setor e diária padrão).');
                    }
                }
                if (error) throw error;
                toast.success('Colaborador atualizado com sucesso!');
            } else {
                const insertPayload = user?.id ? { ...fullPayload, user_id: user.id } : fullPayload;
                let { error } = await supabase.from('equipes').insert(insertPayload);

                if (error && isMissingColumnError(error)) {
                    const fallbackPayload = user?.id ? { ...basePayload, user_id: user.id } : basePayload;
                    const fallback = await supabase.from('equipes').insert(fallbackPayload);
                    error = fallback.error;
                    if (!error) {
                        toast('Colaborador cadastrado (aplique a migration para salvar setor e diária padrão).');
                    }
                }
                if (error) throw error;
                toast.success('Colaborador cadastrado com sucesso!');
            }
            setMemberModalOpen(false);
            await fetchData();
        } catch (err) {
            setMemberError(translateFriendlyError(err));
        } finally {
            setSavingMember(false);
        }
    };

    const handleDeleteMember = async (m: EquipeMember) => {
        if (!window.confirm(`Remover o colaborador "${m.nome}" da equipe ativa?`)) return;
        const { error } = await supabase
            .from('equipes')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', m.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Colaborador removido.');
        fetchData();
    };

    // ── Handlers: Diária ──
    const openNewDiariaModal = () => {
        if (activeEquipe.length === 0) {
            toast.error('Cadastre pelo menos um colaborador antes de lançar diárias.');
            openNewMemberModal();
            return;
        }
        const first = activeEquipe[0];
        setEditingDiaria(null);
        setDiariaEquipeUuid(first.uuid);
        setDiariaSetor(first.setor_talhao || '');
        setDiariaData(getTodayISO());
        setDiariaEntrada('07:00');
        setDiariaStatus('PRESENTE');
        setDiariaValor(
            first.valor_diaria_padrao !== null && first.valor_diaria_padrao !== undefined
                ? String(first.valor_diaria_padrao)
                : ''
        );
        setDiariaHorasExtras('0');
        setDiariaValorExtras('0');
        setDiariaObs('');
        setDiariaError('');
        setDiariaModalOpen(true);
    };

    const openEditDiariaModal = (d: EquipeDiaria) => {
        setEditingDiaria(d);
        setDiariaEquipeUuid(d.equipe_uuid);
        setDiariaSetor(d.setor_talhao || '');
        setDiariaData(d.data_trabalho.split('T')[0]);
        setDiariaEntrada(d.hora_entrada || '07:00');
        setDiariaStatus(d.status);
        setDiariaValor(String(d.valor_diaria ?? 0));
        setDiariaHorasExtras(String(d.horas_extras ?? 0));
        setDiariaValorExtras(String(d.valor_horas_extras ?? 0));
        setDiariaObs(d.observacao || '');
        setDiariaError('');
        setDiariaModalOpen(true);
    };

    const handleSelectDiariaMember = (uuid: string) => {
        setDiariaEquipeUuid(uuid);
        const member = equipeByUuid.get(uuid);
        if (member && !editingDiaria) {
            if (member.setor_talhao) setDiariaSetor(member.setor_talhao);
            if (member.valor_diaria_padrao !== null && member.valor_diaria_padrao !== undefined) {
                setDiariaValor(String(member.valor_diaria_padrao));
            }
        }
    };

    const previewDiariaTotal = useMemo(() => {
        const vDiaria = Number(String(diariaValor).replace(',', '.')) || 0;
        const vExtras = Number(String(diariaValorExtras).replace(',', '.')) || 0;
        return computeTotal(diariaStatus, vDiaria, vExtras);
    }, [diariaStatus, diariaValor, diariaValorExtras]);

    const handleSaveDiaria = async (e: React.FormEvent) => {
        e.preventDefault();
        setDiariaError('');

        const member = equipeByUuid.get(diariaEquipeUuid);
        if (!member) {
            setDiariaError('Selecione um colaborador válido.');
            return;
        }
        if (!diariaData) {
            setDiariaError('Informe a data de trabalho.');
            return;
        }
        const vDiaria = Number(String(diariaValor || '0').replace(',', '.'));
        const hExtras = Number(String(diariaHorasExtras || '0').replace(',', '.'));
        const vExtras = Number(String(diariaValorExtras || '0').replace(',', '.'));

        if (!Number.isFinite(vDiaria) || vDiaria < 0) {
            setDiariaError('Informe um valor de diária válido.');
            return;
        }
        if (!Number.isFinite(hExtras) || hExtras < 0 || !Number.isFinite(vExtras) || vExtras < 0) {
            setDiariaError('Horas extras e valor de extras devem ser zero ou positivos.');
            return;
        }

        const total = computeTotal(diariaStatus, vDiaria, vExtras);
        const payload = {
            equipe_uuid: member.uuid,
            colaborador_nome: member.nome,
            setor_talhao: normalizeUpperText(diariaSetor) || null,
            data_trabalho: diariaData,
            hora_entrada: diariaEntrada.trim() || null,
            horas_extras: hExtras,
            valor_diaria: vDiaria,
            valor_horas_extras: vExtras,
            valor_total: total,
            status: diariaStatus,
            observacao: diariaObs.trim() || null,
            last_updated: new Date().toISOString(),
        };

        setSavingDiaria(true);
        try {
            if (editingDiaria) {
                const { error } = await supabase
                    .from('equipe_diarias')
                    .update(payload)
                    .eq('uuid', editingDiaria.uuid);
                if (error) throw error;
                toast.success('Diária atualizada!');
            } else {
                const insertPayload = user?.id ? { ...payload, user_id: user.id } : payload;
                const { error } = await supabase.from('equipe_diarias').insert(insertPayload);
                if (error) throw error;
                toast.success('Diária registrada!');
            }
            setDiariaModalOpen(false);
            await fetchData();
        } catch (err) {
            if (isMissingRelationError(err as { code?: string; message?: string })) {
                setMigrationPending(true);
                setDiariaError('Tabela equipe_diarias ainda não existe no banco. Aplique a migration 20261227000003_equipe_diarias.sql.');
            } else {
                setDiariaError(translateFriendlyError(err));
            }
        } finally {
            setSavingDiaria(false);
        }
    };

    const handlePayAndPostFinancial = async (d: EquipeDiaria) => {
        if (d.financeiro_lancado) {
            toast('Esta diária já foi lançada no Financeiro.');
            return;
        }
        if (d.status === 'FALTA' || Number(d.valor_total) <= 0) {
            toast.error('Não é possível lançar no Financeiro uma diária com valor zerado.');
            return;
        }
        if (!window.confirm(`Confirmar pagamento de ${formatCurrency(Number(d.valor_total))} para ${d.colaborador_nome} e lançar despesa no Financeiro?`)) {
            return;
        }

        setPayingUuid(d.uuid);
        try {
            const { error: finErr } = await supabase.from('financeiro_transacoes').insert({
                ...(user?.id ? { user_id: user.id } : {}),
                tipo: 'PAGAR',
                descricao: `DIÁRIA - ${d.colaborador_nome} (${formatDateBR(d.data_trabalho)})`,
                valor: Number(d.valor_total),
                vencimento: d.data_trabalho.split('T')[0],
                data_pagamento: todayISO,
                status: 'PAGO',
                categoria: 'MÃO DE OBRA',
                origem_uuid: d.uuid,
                entidade_nome: d.colaborador_nome,
                last_updated: new Date().toISOString(),
            });
            if (finErr) throw finErr;

            const { error: upErr } = await supabase
                .from('equipe_diarias')
                .update({
                    status: 'PAGO',
                    financeiro_lancado: true,
                    last_updated: new Date().toISOString(),
                })
                .eq('uuid', d.uuid);
            if (upErr) throw upErr;

            toast.success('Diária paga e lançada no Financeiro!');
            await fetchData();
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setPayingUuid(null);
        }
    };

    const handleDeleteDiaria = async (d: EquipeDiaria) => {
        if (!window.confirm(`Excluir o registro de diária de ${d.colaborador_nome} em ${formatDateBR(d.data_trabalho)}?`)) return;
        const { error } = await supabase
            .from('equipe_diarias')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', d.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Diária removida.');
        fetchData();
    };

    const inputClass =
        'w-full min-h-[42px] rounded-xl bg-[var(--surface)] border border-[var(--outline)] px-3.5 py-2 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]';

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto flex flex-col gap-6 animate-fade-in">
            {/* Cabeçalho */}
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-black text-[var(--on-surface)] tracking-tight">
                        Gestão de Equipe e Diárias
                    </h1>
                    <p className="text-sm text-[var(--on-surface-variant)] mt-0.5">
                        Controle de presença diária, alocação por talhão e acerto semanal integrado ao Financeiro
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={openNewMemberModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] hover:border-[var(--accent)] text-sm font-bold text-[var(--on-surface)] transition-colors cursor-pointer"
                    >
                        <UserPlus className="w-4 h-4 text-[var(--accent)]" />
                        Novo Colaborador
                    </button>
                    <button
                        type="button"
                        onClick={openNewDiariaModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-sm font-bold transition-all cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        Lançar Diária
                    </button>
                </div>
            </header>

            {/* Aviso caso migration ainda não tenha sido aplicada */}
            {migrationPending && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="text-sm text-[var(--on-surface)]">
                        <p className="font-bold">Migration pendente no Supabase para lançamentos de diárias</p>
                        <p className="text-xs text-[var(--on-surface-variant)] mt-0.5">
                            A aba <strong>Equipe Cadastrada</strong> já funciona normalmente com a tabela <code>public.equipes</code>. Para ativar o registro de ponto e diárias, aplique o arquivo <code>supabase/migrations/20261227000003_equipe_diarias.sql</code>.
                        </p>
                    </div>
                </div>
            )}

            {/* KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Presentes Hoje
                        </span>
                        <Users className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--accent)] tabular-nums">
                        {kpis.presentesHoje} / {kpis.totalEquipeAtiva}
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {formatDateBR(todayISO)}
                    </span>
                </article>

                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Folha Diárias ({monthRange.label})
                        </span>
                        <DollarSign className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {formatCurrency(kpis.totalFolha)}
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {kpis.totalDiariasCount} diária(s) registrada(s)
                    </span>
                </article>

                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Horas Extras
                        </span>
                        <Clock className="w-4 h-4 text-amber-500" />
                    </div>
                    <p className="text-3xl font-black text-amber-500 tabular-nums">
                        {kpis.totalHorasExtras.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {formatCurrency(kpis.totalValorExtras)} em extras
                    </span>
                </article>
            </div>

            {/* Abas e Filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('diarias')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            activeTab === 'diarias'
                                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                : 'bg-[var(--surface-container)] text-[var(--on-surface-variant)] border-[var(--outline)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        Registro de Ponto e Diárias ({diarias.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('equipe')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            activeTab === 'equipe'
                                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                : 'bg-[var(--surface-container)] text-[var(--on-surface-variant)] border-[var(--outline)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        Equipe Cadastrada ({equipe.length})
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative">
                        <Search className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar colaborador ou setor..."
                            className="min-h-[38px] pl-9 pr-3 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-xs text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)]"
                        />
                    </div>
                    <div className="relative flex items-center">
                        <Calendar className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3 pointer-events-none" />
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            aria-label="Competência"
                            className="min-h-[38px] pl-9 pr-3 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={fetchData}
                        aria-label="Atualizar dados"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-[var(--on-surface)] hover:border-[var(--accent)] cursor-pointer"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            {/* Tabela: Registro de Ponto e Diárias */}
            {activeTab === 'diarias' && (
                <section className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--outline)] flex items-center justify-between gap-2">
                        <h2 className="text-base font-extrabold text-[var(--on-surface)]">
                            Registro de Ponto e Diárias
                        </h2>
                        <span className="text-xs font-semibold text-[var(--on-surface-variant)] tabular-nums">
                            Competência: {monthRange.label}
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--outline)] text-[var(--on-surface-variant)] text-xs font-bold uppercase tracking-wider">
                                    <th className="py-3 px-5">Data</th>
                                    <th className="py-3 px-5">Colaborador</th>
                                    <th className="py-3 px-5">Função / Setor</th>
                                    <th className="py-3 px-5">Entrada</th>
                                    <th className="py-3 px-5">Valor Total</th>
                                    <th className="py-3 px-5">Status</th>
                                    <th className="py-3 px-5 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--outline)] text-sm">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Carregando diárias...
                                        </td>
                                    </tr>
                                ) : filteredDiarias.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Nenhuma diária registrada para {monthRange.label}. Clique em <strong>Lançar Diária</strong> para começar.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredDiarias.map((d) => {
                                        const member = equipeByUuid.get(d.equipe_uuid);
                                        const meta = STATUS_META[d.status] || STATUS_META.PRESENTE;
                                        return (
                                            <tr key={d.uuid} className="hover:bg-[var(--surface)]/50 transition-colors">
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] font-semibold tabular-nums whitespace-nowrap">
                                                    {formatDateBR(d.data_trabalho)}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] font-bold">
                                                    {d.colaborador_nome}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface-variant)]">
                                                    {[member?.cargo, d.setor_talhao].filter(Boolean).join(' • ') || '-'}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] tabular-nums">
                                                    {d.hora_entrada || '-'}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] font-bold tabular-nums whitespace-nowrap">
                                                    {formatCurrency(Number(d.valor_total || 0))}
                                                    {Number(d.horas_extras) > 0 && (
                                                        <span className="block text-[11px] font-medium text-amber-500">
                                                            +{Number(d.horas_extras).toLocaleString('pt-BR')}h extra
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-5">
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${meta.className}`}>
                                                        {meta.label}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-5">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {!d.financeiro_lancado && d.status !== 'FALTA' && Number(d.valor_total) > 0 && (
                                                            <button
                                                                type="button"
                                                                disabled={payingUuid === d.uuid}
                                                                onClick={() => handlePayAndPostFinancial(d)}
                                                                title="Marcar como pago e lançar no Financeiro"
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
                                                            >
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                                {payingUuid === d.uuid ? 'Lançando...' : 'Pagar'}
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditDiariaModal(d)}
                                                            aria-label="Editar diária"
                                                            className="p-1.5 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteDiaria(d)}
                                                            aria-label="Excluir diária"
                                                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--on-surface-variant)] hover:text-red-500 cursor-pointer"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* Tabela: Equipe Cadastrada */}
            {activeTab === 'equipe' && (
                <section className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--outline)] flex items-center justify-between gap-2">
                        <h2 className="text-base font-extrabold text-[var(--on-surface)]">
                            Equipe Cadastrada
                        </h2>
                        <span className="text-xs font-semibold text-[var(--on-surface-variant)]">
                            Sincronizado com o app Mobile
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--outline)] text-[var(--on-surface-variant)] text-xs font-bold uppercase tracking-wider">
                                    <th className="py-3 px-5">Nome</th>
                                    <th className="py-3 px-5">Cargo</th>
                                    <th className="py-3 px-5">Setor Padrão</th>
                                    <th className="py-3 px-5">Documento</th>
                                    <th className="py-3 px-5">Diária Padrão</th>
                                    <th className="py-3 px-5 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--outline)] text-sm">
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Carregando equipe...
                                        </td>
                                    </tr>
                                ) : filteredEquipe.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Nenhum colaborador cadastrado. Clique em <strong>Novo Colaborador</strong> para começar.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredEquipe.map((m) => (
                                        <tr key={m.uuid} className="hover:bg-[var(--surface)]/50 transition-colors">
                                            <td className="py-3.5 px-5 text-[var(--on-surface)] font-bold">
                                                {m.nome}
                                            </td>
                                            <td className="py-3.5 px-5">
                                                <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[var(--primary)]/15 text-[var(--accent)] text-xs font-bold">
                                                    {m.cargo}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-5 text-[var(--on-surface-variant)]">
                                                {m.setor_talhao || '-'}
                                            </td>
                                            <td className="py-3.5 px-5 text-[var(--on-surface-variant)] tabular-nums">
                                                {m.documento || '-'}
                                            </td>
                                            <td className="py-3.5 px-5 text-[var(--on-surface)] font-bold tabular-nums">
                                                {formatCurrency(Number(m.valor_diaria_padrao || 0))}
                                            </td>
                                            <td className="py-3.5 px-5">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditMemberModal(m)}
                                                        aria-label="Editar colaborador"
                                                        className="p-1.5 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteMember(m)}
                                                        aria-label="Remover colaborador"
                                                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--on-surface-variant)] hover:text-red-500 cursor-pointer"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* Modal: Novo / Editar Colaborador */}
            {memberModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 flex flex-col gap-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-extrabold text-[var(--on-surface)]">
                                {editingMember ? 'Editar Colaborador' : 'Novo Colaborador'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setMemberModalOpen(false)}
                                className="p-1.5 rounded-lg text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {memberError && (
                            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-red-600 dark:text-red-400">
                                {memberError}
                            </div>
                        )}

                        <form onSubmit={handleSaveMember} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Nome completo *</label>
                                <input
                                    type="text"
                                    value={memberNome}
                                    onChange={(e) => setMemberNome(formatUpperInput(e.target.value))}
                                    onBlur={() => setMemberNome((v) => normalizeUpperText(v))}
                                    placeholder="EX.: MARCOS OLIVEIRA"
                                    className={inputClass}
                                    required
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Cargo / Função</label>
                                <select
                                    value={memberCargo}
                                    onChange={(e) => setMemberCargo(e.target.value)}
                                    className={inputClass}
                                >
                                    {CARGOS_OPTIONS.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">CPF / CNPJ (opcional)</label>
                                <input
                                    type="text"
                                    value={memberDoc}
                                    onChange={(e) => setMemberDoc(maskCpfCnpj(e.target.value))}
                                    placeholder="000.000.000-00"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Setor / Talhão padrão</label>
                                <input
                                    type="text"
                                    value={memberSetor}
                                    onChange={(e) => setMemberSetor(formatUpperInput(e.target.value))}
                                    placeholder="EX.: ESTUFA 01"
                                    className={inputClass}
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Valor diária padrão (R$)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={memberDiariaPadrao}
                                    onChange={(e) => setMemberDiariaPadrao(e.target.value)}
                                    placeholder="140.00"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </div>

                            <div className="sm:col-span-2 flex justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setMemberModalOpen(false)}
                                    className="min-h-[42px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingMember}
                                    className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                    {savingMember ? 'Salvando...' : editingMember ? 'Atualizar' : 'Cadastrar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Lançar / Editar Diária */}
            {diariaModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 flex flex-col gap-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-extrabold text-[var(--on-surface)]">
                                {editingDiaria ? 'Editar Diária' : 'Lançar Diária'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setDiariaModalOpen(false)}
                                className="p-1.5 rounded-lg text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {diariaError && (
                            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-red-600 dark:text-red-400">
                                {diariaError}
                            </div>
                        )}

                        <form onSubmit={handleSaveDiaria} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Colaborador *</label>
                                <select
                                    value={diariaEquipeUuid}
                                    onChange={(e) => handleSelectDiariaMember(e.target.value)}
                                    className={inputClass}
                                >
                                    {equipe.map((m) => (
                                        <option key={m.uuid} value={m.uuid}>
                                            {m.nome} ({m.cargo})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Data *</label>
                                <input
                                    type="date"
                                    value={diariaData}
                                    onChange={(e) => setDiariaData(e.target.value)}
                                    className={`${inputClass} tabular-nums`}
                                    required
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Hora entrada</label>
                                <input
                                    type="time"
                                    value={diariaEntrada}
                                    onChange={(e) => setDiariaEntrada(e.target.value)}
                                    className={`${inputClass} tabular-nums`}
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Setor / Talhão</label>
                                <input
                                    type="text"
                                    value={diariaSetor}
                                    onChange={(e) => setDiariaSetor(formatUpperInput(e.target.value))}
                                    placeholder="EX.: ESTUFA 01"
                                    className={inputClass}
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Status</label>
                                <select
                                    value={diariaStatus}
                                    onChange={(e) => setDiariaStatus(e.target.value as DiariaStatus)}
                                    className={inputClass}
                                >
                                    <option value="PRESENTE">Presente</option>
                                    <option value="MEIA_DIARIA">Meia diária</option>
                                    <option value="FALTA">Falta</option>
                                    <option value="PAGO">Pago</option>
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Valor diária (R$)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={diariaValor}
                                    onChange={(e) => setDiariaValor(e.target.value)}
                                    placeholder="140.00"
                                    className={`${inputClass} tabular-nums`}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-[var(--on-surface)]">H. Extras</label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        value={diariaHorasExtras}
                                        onChange={(e) => setDiariaHorasExtras(e.target.value)}
                                        className={`${inputClass} tabular-nums`}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-[var(--on-surface)]">R$ Extras</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={diariaValorExtras}
                                        onChange={(e) => setDiariaValorExtras(e.target.value)}
                                        className={`${inputClass} tabular-nums`}
                                    />
                                </div>
                            </div>

                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Observação (opcional)</label>
                                <input
                                    type="text"
                                    value={diariaObs}
                                    onChange={(e) => setDiariaObs(e.target.value)}
                                    placeholder="Ex.: Colheita estendida no período da tarde"
                                    className={inputClass}
                                />
                            </div>

                            <div className="sm:col-span-2 rounded-xl bg-[var(--surface)] border border-[var(--outline)] px-4 py-3 flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                                    Total calculado
                                </span>
                                <span className="text-lg font-black text-[var(--accent)] tabular-nums">
                                    {formatCurrency(previewDiariaTotal)}
                                </span>
                            </div>

                            <div className="sm:col-span-2 flex justify-end gap-2.5 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setDiariaModalOpen(false)}
                                    className="min-h-[42px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingDiaria}
                                    className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                    {savingDiaria ? 'Salvando...' : editingDiaria ? 'Salvar alteração' : 'Registrar diária'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
