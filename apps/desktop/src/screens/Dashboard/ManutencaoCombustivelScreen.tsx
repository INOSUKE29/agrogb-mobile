import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    CheckCircle2,
    DollarSign,
    Fuel,
    Gauge,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    Wrench,
    X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useBreadcrumbs } from '../../contexts/BreadcrumbContext';
import {
    formatUpperInput,
    normalizeUpperText,
    translateFriendlyError,
} from '../../utils/formStandard';

type TipoManutencao = 'PREVENTIVA' | 'CORRETIVA' | 'REVISAO';
type StatusManutencao = 'AGENDADA' | 'EM_ANDAMENTO' | 'CONCLUIDA';
type TipoCombustivel = 'DIESEL_S10' | 'DIESEL_S500' | 'GASOLINA' | 'ETANOL' | 'ARLA_32';

interface MaquinaRef {
    uuid: string;
    nome: string;
    tipo?: string | null;
    horimetro_atual?: number | null;
}

interface ManutencaoItem {
    uuid: string;
    maquina_uuid?: string | null;
    maquina_nome?: string | null;
    data?: string | null;
    tipo_manutencao?: TipoManutencao | null;
    descricao?: string | null;
    horimetro_registro?: number | null;
    proxima_revisao_h?: number | null;
    fornecedor_oficina?: string | null;
    valor?: number | null;
    status?: StatusManutencao | null;
    financeiro_lancado?: boolean | null;
    observacao?: string | null;
    created_at?: string | null;
}

interface AbastecimentoItem {
    uuid: string;
    maquina_uuid?: string | null;
    maquina_nome: string;
    data_abastecimento: string;
    tipo_combustivel: TipoCombustivel;
    litros: number;
    valor_litro: number;
    valor_total: number;
    horimetro_atual?: number | null;
    operador_nome?: string | null;
    posto_origem?: string | null;
    observacao?: string | null;
    financeiro_lancado?: boolean | null;
}

const TIPOS_MANUTENCAO: Array<{ value: TipoManutencao; label: string }> = [
    { value: 'PREVENTIVA', label: 'Preventiva' },
    { value: 'CORRETIVA', label: 'Corretiva' },
    { value: 'REVISAO', label: 'Revisão' },
];

const STATUS_MANUTENCAO: Array<{ value: StatusManutencao; label: string; badgeClass: string }> = [
    {
        value: 'AGENDADA',
        label: 'Agendada',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
    },
    {
        value: 'EM_ANDAMENTO',
        label: 'Em Andamento',
        badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
    },
    {
        value: 'CONCLUIDA',
        label: 'Concluída',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
    },
];

const COMBUSTIVEIS: Array<{ value: TipoCombustivel; label: string }> = [
    { value: 'DIESEL_S10', label: 'Diesel S10' },
    { value: 'DIESEL_S500', label: 'Diesel S500' },
    { value: 'GASOLINA', label: 'Gasolina' },
    { value: 'ETANOL', label: 'Etanol' },
    { value: 'ARLA_32', label: 'Arla 32' },
];

function getTodayISO(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getCurrentMonth(): string {
    return getTodayISO().slice(0, 7);
}

function toIsoDate(raw?: string | null): string {
    if (!raw) return '';
    const trimmed = String(raw).trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    return '';
}

function formatDateBR(raw?: string | null): string {
    const iso = toIsoDate(raw);
    if (!iso) return raw ? String(raw) : '-';
    const parts = iso.split('-');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatCurrency(value: number): string {
    return Number(value || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}

function parseDecimalInput(raw: string): number {
    const cleaned = String(raw || '').replace(',', '.').trim();
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
}

function isMigrationIssue(err: { code?: string; message?: string } | null | undefined): boolean {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        code === '42703' ||
        code === 'PGRST204' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist') ||
        msg.includes('column')
    );
}

function getCombustivelLabel(value?: string | null): string {
    return COMBUSTIVEIS.find((c) => c.value === value)?.label || String(value || '-');
}

function getTipoManutencaoLabel(value?: string | null): string {
    return TIPOS_MANUTENCAO.find((t) => t.value === value)?.label || 'Preventiva';
}

function getStatusMeta(value?: string | null) {
    return STATUS_MANUTENCAO.find((s) => s.value === value) || STATUS_MANUTENCAO[2];
}

export default function ManutencaoCombustivelScreen() {
    const { user } = useAuth();
    const { setTitle, setBreadcrumbs } = useBreadcrumbs();

    const [activeTab, setActiveTab] = useState<'manutencao' | 'combustivel'>('manutencao');
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
    const [searchTerm, setSearchTerm] = useState('');

    const [maquinas, setMaquinas] = useState<MaquinaRef[]>([]);
    const [manutencoes, setManutencoes] = useState<ManutencaoItem[]>([]);
    const [abastecimentos, setAbastecimentos] = useState<AbastecimentoItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [migrationPending, setMigrationPending] = useState(false);
    const [postingUuid, setPostingUuid] = useState<string | null>(null);

    // Modal Manutenção
    const [osModalOpen, setOsModalOpen] = useState(false);
    const [editingOs, setEditingOs] = useState<ManutencaoItem | null>(null);
    const [osMaquinaUuid, setOsMaquinaUuid] = useState('');
    const [osMaquinaNome, setOsMaquinaNome] = useState('');
    const [osTipo, setOsTipo] = useState<TipoManutencao>('PREVENTIVA');
    const [osData, setOsData] = useState(getTodayISO());
    const [osDescricao, setOsDescricao] = useState('');
    const [osHorimetro, setOsHorimetro] = useState('');
    const [osProximaRev, setOsProximaRev] = useState('');
    const [osOficina, setOsOficina] = useState('');
    const [osValor, setOsValor] = useState('');
    const [osStatus, setOsStatus] = useState<StatusManutencao>('CONCLUIDA');
    const [osObs, setOsObs] = useState('');
    const [osError, setOsError] = useState('');
    const [savingOs, setSavingOs] = useState(false);

    // Modal Abastecimento
    const [fuelModalOpen, setFuelModalOpen] = useState(false);
    const [editingFuel, setEditingFuel] = useState<AbastecimentoItem | null>(null);
    const [fuelMaquinaUuid, setFuelMaquinaUuid] = useState('');
    const [fuelMaquinaNome, setFuelMaquinaNome] = useState('');
    const [fuelData, setFuelData] = useState(getTodayISO());
    const [fuelTipo, setFuelTipo] = useState<TipoCombustivel>('DIESEL_S10');
    const [fuelLitros, setFuelLitros] = useState('');
    const [fuelValorLitro, setFuelValorLitro] = useState('');
    const [fuelHorimetro, setFuelHorimetro] = useState('');
    const [fuelOperador, setFuelOperador] = useState('');
    const [fuelPosto, setFuelPosto] = useState('');
    const [fuelObs, setFuelObs] = useState('');
    const [fuelError, setFuelError] = useState('');
    const [savingFuel, setSavingFuel] = useState(false);

    useEffect(() => {
        setTitle('Manutenção e Combustível');
        setBreadcrumbs([
            { label: 'Logística e Suprimentos', path: '/dashboard/cliente/frota' },
            { label: 'Manutenção e Combustível' },
        ]);
        return () => {
            setTitle('');
            setBreadcrumbs([]);
        };
    }, [setTitle, setBreadcrumbs]);

    const monthBounds = useMemo(() => {
        const [yStr, mStr] = selectedMonth.split('-');
        const y = Number(yStr);
        const m = Number(mStr);
        const lastDay = new Date(y, m, 0).getDate();
        return {
            start: `${selectedMonth}-01`,
            end: `${selectedMonth}-${String(lastDay).padStart(2, '0')}`,
        };
    }, [selectedMonth]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        let needsMigration = false;
        try {
            // 1. Máquinas (v2_maquinas com fallback para maquinas)
            let loadedMachines: MaquinaRef[] = [];
            const v2Res = await supabase.from('v2_maquinas').select('*').order('nome', { ascending: true });
            if (!v2Res.error && Array.isArray(v2Res.data)) {
                loadedMachines = v2Res.data.map((m: Record<string, unknown>) => ({
                    uuid: String(m.id || m.uuid || ''),
                    nome: String(m.nome || ''),
                    tipo: m.tipo ? String(m.tipo) : null,
                    horimetro_atual:
                        m.horimetro_atual !== null && m.horimetro_atual !== undefined
                            ? Number(m.horimetro_atual)
                            : m.horimetro !== null && m.horimetro !== undefined
                                ? Number(m.horimetro)
                                : null,
                }));
            } else {
                const legacyRes = await supabase
                    .from('maquinas')
                    .select('*')
                    .eq('is_deleted', 0)
                    .order('nome', { ascending: true });
                if (!legacyRes.error && Array.isArray(legacyRes.data)) {
                    loadedMachines = legacyRes.data.map((m: Record<string, unknown>) => ({
                        uuid: String(m.uuid || m.id || ''),
                        nome: String(m.nome || ''),
                        tipo: m.tipo ? String(m.tipo) : null,
                        horimetro_atual:
                            m.horimetro_atual !== null && m.horimetro_atual !== undefined
                                ? Number(m.horimetro_atual)
                                : null,
                    }));
                }
            }
            setMaquinas(loadedMachines.filter((m) => m.uuid && m.nome));

            // 2. Manutenção de máquinas
            const osRes = await supabase
                .from('manutencao_frota')
                .select('*')
                .eq('is_deleted', 0)
                .order('created_at', { ascending: false });

            if (osRes.error) {
                if (isMigrationIssue(osRes.error)) needsMigration = true;
                else toast.error(translateFriendlyError(osRes.error));
                setManutencoes([]);
            } else {
                setManutencoes((osRes.data as ManutencaoItem[]) || []);
            }

            // 3. Abastecimentos do mês
            const fuelRes = await supabase
                .from('frota_abastecimentos')
                .select('*')
                .eq('is_deleted', 0)
                .gte('data_abastecimento', monthBounds.start)
                .lte('data_abastecimento', monthBounds.end)
                .order('data_abastecimento', { ascending: false })
                .order('created_at', { ascending: false });

            if (fuelRes.error) {
                if (isMigrationIssue(fuelRes.error)) needsMigration = true;
                else toast.error(translateFriendlyError(fuelRes.error));
                setAbastecimentos([]);
            } else {
                setAbastecimentos((fuelRes.data as AbastecimentoItem[]) || []);
            }

            setMigrationPending(needsMigration);
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setLoading(false);
        }
    }, [monthBounds.start, monthBounds.end]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const maquinaByUuid = useMemo(() => {
        const map = new Map<string, MaquinaRef>();
        maquinas.forEach((m) => map.set(m.uuid, m));
        return map;
    }, [maquinas]);

    const manutencoesMes = useMemo(() => {
        return manutencoes.filter((item) => {
            const iso = toIsoDate(item.data) || toIsoDate(item.created_at);
            return iso.startsWith(selectedMonth);
        });
    }, [manutencoes, selectedMonth]);

    const filteredManutencoes = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return manutencoesMes;
        return manutencoesMes.filter((item) => {
            const maq = item.maquina_nome || (item.maquina_uuid ? maquinaByUuid.get(item.maquina_uuid)?.nome || '' : '');
            const hay = `${maq} ${item.descricao || ''} ${item.fornecedor_oficina || ''} ${item.observacao || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [manutencoesMes, searchTerm, maquinaByUuid]);

    const filteredAbastecimentos = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return abastecimentos;
        return abastecimentos.filter((item) => {
            const hay = `${item.maquina_nome} ${item.tipo_combustivel} ${item.operador_nome || ''} ${item.posto_origem || ''} ${item.observacao || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [abastecimentos, searchTerm]);

    // KPIs reais
    const kpis = useMemo(() => {
        const osPendentes = manutencoes.filter(
            (m) => m.status === 'AGENDADA' || m.status === 'EM_ANDAMENTO'
        ).length;
        const custoManutencaoMes = manutencoesMes.reduce(
            (acc, m) => acc + Number(m.valor || 0),
            0
        );
        const litrosMes = abastecimentos.reduce(
            (acc, a) => acc + Number(a.litros || 0),
            0
        );
        const custoCombustivelMes = abastecimentos.reduce(
            (acc, a) => acc + Number(a.valor_total || 0),
            0
        );
        const precoMedioLitro = litrosMes > 0 ? custoCombustivelMes / litrosMes : 0;

        return {
            osPendentes,
            custoManutencaoMes,
            litrosMes,
            custoCombustivelMes,
            precoMedioLitro,
        };
    }, [manutencoes, manutencoesMes, abastecimentos]);

    const calculatedFuelTotal = useMemo(() => {
        const l = parseDecimalInput(fuelLitros);
        const vl = parseDecimalInput(fuelValorLitro);
        return Math.max(0, l * vl);
    }, [fuelLitros, fuelValorLitro]);

    // ── Handlers OS ──
    const openNewOsModal = () => {
        setEditingOs(null);
        const first = maquinas[0];
        setOsMaquinaUuid(first?.uuid || '');
        setOsMaquinaNome(first?.nome || '');
        setOsTipo('PREVENTIVA');
        setOsData(getTodayISO());
        setOsDescricao('');
        setOsHorimetro(first?.horimetro_atual !== null && first?.horimetro_atual !== undefined ? String(first.horimetro_atual) : '');
        setOsProximaRev('');
        setOsOficina('');
        setOsValor('');
        setOsStatus('CONCLUIDA');
        setOsObs('');
        setOsError('');
        setOsModalOpen(true);
    };

    const openEditOsModal = (item: ManutencaoItem) => {
        setEditingOs(item);
        setOsMaquinaUuid(item.maquina_uuid || '');
        setOsMaquinaNome(
            item.maquina_nome || (item.maquina_uuid ? maquinaByUuid.get(item.maquina_uuid)?.nome || '' : '')
        );
        setOsTipo((item.tipo_manutencao as TipoManutencao) || 'PREVENTIVA');
        setOsData(toIsoDate(item.data) || getTodayISO());
        setOsDescricao(item.descricao || '');
        setOsHorimetro(item.horimetro_registro !== null && item.horimetro_registro !== undefined ? String(item.horimetro_registro) : '');
        setOsProximaRev(item.proxima_revisao_h !== null && item.proxima_revisao_h !== undefined ? String(item.proxima_revisao_h) : '');
        setOsOficina(item.fornecedor_oficina || '');
        setOsValor(item.valor !== null && item.valor !== undefined ? String(item.valor) : '');
        setOsStatus((item.status as StatusManutencao) || 'CONCLUIDA');
        setOsObs(item.observacao || '');
        setOsError('');
        setOsModalOpen(true);
    };

    const handleSelectOsMachine = (uuid: string) => {
        setOsMaquinaUuid(uuid);
        const found = maquinaByUuid.get(uuid);
        if (found) {
            setOsMaquinaNome(found.nome);
            if (!editingOs && found.horimetro_atual !== null && found.horimetro_atual !== undefined) {
                setOsHorimetro(String(found.horimetro_atual));
            }
        }
    };

    const handleSaveOs = async (e: React.FormEvent) => {
        e.preventDefault();
        setOsError('');

        const cleanNome = normalizeUpperText(osMaquinaNome);
        const cleanDesc = normalizeUpperText(osDescricao);
        const valorNum = parseDecimalInput(osValor);

        if (cleanNome.length < 2) {
            setOsError('Selecione ou informe o nome da máquina.');
            return;
        }
        if (cleanDesc.length < 3) {
            setOsError('Descreva o serviço de manutenção.');
            return;
        }
        if (!osData) {
            setOsError('Informe a data da manutenção.');
            return;
        }
        if (valorNum < 0) {
            setOsError('O valor não pode ser negativo.');
            return;
        }

        const payload: Record<string, unknown> = {
            maquina_uuid: osMaquinaUuid || null,
            maquina_nome: cleanNome,
            tipo_manutencao: osTipo,
            data: osData,
            descricao: cleanDesc,
            horimetro_registro: osHorimetro.trim() ? parseDecimalInput(osHorimetro) : null,
            proxima_revisao_h: osProximaRev.trim() ? parseDecimalInput(osProximaRev) : null,
            fornecedor_oficina: osOficina.trim() ? normalizeUpperText(osOficina) : null,
            valor: valorNum,
            status: osStatus,
            observacao: osObs.trim() || null,
            last_updated: new Date().toISOString(),
        };

        setSavingOs(true);
        try {
            if (editingOs) {
                const { error } = await supabase
                    .from('manutencao_frota')
                    .update(payload)
                    .eq('uuid', editingOs.uuid);
                if (error) throw error;
                toast.success('Ordem de manutenção atualizada!');
            } else {
                const insertPayload: Record<string, unknown> = user?.id
                    ? { ...payload, user_id: user.id }
                    : payload;
                const { error } = await supabase.from('manutencao_frota').insert(insertPayload);
                if (error) throw error;
                toast.success('Ordem de manutenção registrada!');
            }
            setOsModalOpen(false);
            await fetchData();
        } catch (err) {
            setOsError(translateFriendlyError(err));
        } finally {
            setSavingOs(false);
        }
    };

    const handlePostOsFinancial = async (item: ManutencaoItem) => {
        if (item.financeiro_lancado) {
            toast('Esta manutenção já foi lançada no Financeiro.');
            return;
        }
        const valor = Number(item.valor || 0);
        if (valor <= 0) {
            toast.error('Informe um valor maior que R$ 0,00 para lançar no Financeiro.');
            return;
        }
        const maqLabel = item.maquina_nome || (item.maquina_uuid ? maquinaByUuid.get(item.maquina_uuid)?.nome || 'MÁQUINA' : 'MÁQUINA');
        if (!window.confirm(`Lançar despesa de ${formatCurrency(valor)} (${maqLabel}) no Financeiro?`)) return;

        setPostingUuid(item.uuid);
        try {
            const isoDate = toIsoDate(item.data) || getTodayISO();
            const finPayload: Record<string, unknown> = {
                ...(user?.id ? { user_id: user.id } : {}),
                tipo: 'PAGAR',
                descricao: `MANUTENÇÃO FROTA - ${maqLabel}: ${item.descricao || 'SERVIÇO'}`,
                valor,
                vencimento: isoDate,
                data_pagamento: getTodayISO(),
                status: 'PAGO',
                categoria: 'MANUTENÇÃO FROTA',
                origem_uuid: item.uuid,
                entidade_nome: item.fornecedor_oficina || maqLabel,
                last_updated: new Date().toISOString(),
            };
            const { error: finErr } = await supabase.from('financeiro_transacoes').insert(finPayload);
            if (finErr) throw finErr;

            const { error: upErr } = await supabase
                .from('manutencao_frota')
                .update({
                    financeiro_lancado: true,
                    status: 'CONCLUIDA',
                    last_updated: new Date().toISOString(),
                })
                .eq('uuid', item.uuid);
            if (upErr) throw upErr;

            toast.success('Despesa lançada no Financeiro!');
            await fetchData();
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setPostingUuid(null);
        }
    };

    const handleDeleteOs = async (item: ManutencaoItem) => {
        if (!window.confirm(`Remover o registro "${item.descricao || 'Manutenção'}"?`)) return;
        const { error } = await supabase
            .from('manutencao_frota')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', item.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Registro removido.');
        fetchData();
    };

    // ── Handlers Combustível ──
    const openNewFuelModal = () => {
        setEditingFuel(null);
        const first = maquinas[0];
        setFuelMaquinaUuid(first?.uuid || '');
        setFuelMaquinaNome(first?.nome || '');
        setFuelData(getTodayISO());
        setFuelTipo('DIESEL_S10');
        setFuelLitros('');
        setFuelValorLitro('');
        setFuelHorimetro(first?.horimetro_atual !== null && first?.horimetro_atual !== undefined ? String(first.horimetro_atual) : '');
        setFuelOperador('');
        setFuelPosto('');
        setFuelObs('');
        setFuelError('');
        setFuelModalOpen(true);
    };

    const openEditFuelModal = (item: AbastecimentoItem) => {
        setEditingFuel(item);
        setFuelMaquinaUuid(item.maquina_uuid || '');
        setFuelMaquinaNome(item.maquina_nome);
        setFuelData(toIsoDate(item.data_abastecimento) || getTodayISO());
        setFuelTipo(item.tipo_combustivel);
        setFuelLitros(String(item.litros ?? 0));
        setFuelValorLitro(String(item.valor_litro ?? 0));
        setFuelHorimetro(item.horimetro_atual !== null && item.horimetro_atual !== undefined ? String(item.horimetro_atual) : '');
        setFuelOperador(item.operador_nome || '');
        setFuelPosto(item.posto_origem || '');
        setFuelObs(item.observacao || '');
        setFuelError('');
        setFuelModalOpen(true);
    };

    const handleSelectFuelMachine = (uuid: string) => {
        setFuelMaquinaUuid(uuid);
        const found = maquinaByUuid.get(uuid);
        if (found) {
            setFuelMaquinaNome(found.nome);
            if (!editingFuel && found.horimetro_atual !== null && found.horimetro_atual !== undefined) {
                setFuelHorimetro(String(found.horimetro_atual));
            }
        }
    };

    const handleSaveFuel = async (e: React.FormEvent) => {
        e.preventDefault();
        setFuelError('');

        const cleanNome = normalizeUpperText(fuelMaquinaNome);
        const litrosNum = parseDecimalInput(fuelLitros);
        const valorLitroNum = parseDecimalInput(fuelValorLitro);
        const valorTotalNum = Number((litrosNum * valorLitroNum).toFixed(2));

        if (cleanNome.length < 2) {
            setFuelError('Selecione ou informe o nome da máquina.');
            return;
        }
        if (!fuelData) {
            setFuelError('Informe a data do abastecimento.');
            return;
        }
        if (litrosNum <= 0) {
            setFuelError('A quantidade de litros deve ser maior que zero.');
            return;
        }
        if (valorLitroNum < 0) {
            setFuelError('Valor por litro inválido.');
            return;
        }

        const payload: Record<string, unknown> = {
            maquina_uuid: fuelMaquinaUuid || null,
            maquina_nome: cleanNome,
            data_abastecimento: fuelData,
            tipo_combustivel: fuelTipo,
            litros: litrosNum,
            valor_litro: valorLitroNum,
            valor_total: valorTotalNum,
            horimetro_atual: fuelHorimetro.trim() ? parseDecimalInput(fuelHorimetro) : null,
            operador_nome: fuelOperador.trim() ? normalizeUpperText(fuelOperador) : null,
            posto_origem: fuelPosto.trim() ? normalizeUpperText(fuelPosto) : null,
            observacao: fuelObs.trim() || null,
            last_updated: new Date().toISOString(),
        };

        setSavingFuel(true);
        try {
            if (editingFuel) {
                const { error } = await supabase
                    .from('frota_abastecimentos')
                    .update(payload)
                    .eq('uuid', editingFuel.uuid);
                if (error) throw error;
                toast.success('Abastecimento atualizado!');
            } else {
                const insertPayload: Record<string, unknown> = user?.id
                    ? { ...payload, user_id: user.id }
                    : payload;
                const { error } = await supabase.from('frota_abastecimentos').insert(insertPayload);
                if (error) throw error;
                toast.success('Abastecimento registrado!');
            }
            setFuelModalOpen(false);
            await fetchData();
        } catch (err) {
            setFuelError(translateFriendlyError(err));
        } finally {
            setSavingFuel(false);
        }
    };

    const handlePostFuelFinancial = async (item: AbastecimentoItem) => {
        if (item.financeiro_lancado) {
            toast('Este abastecimento já foi lançado no Financeiro.');
            return;
        }
        const valor = Number(item.valor_total || 0);
        if (valor <= 0) {
            toast.error('Informe um valor maior que R$ 0,00 para lançar no Financeiro.');
            return;
        }
        if (!window.confirm(`Lançar despesa de combustível (${formatCurrency(valor)}) para ${item.maquina_nome}?`)) {
            return;
        }

        setPostingUuid(item.uuid);
        try {
            const finPayload: Record<string, unknown> = {
                ...(user?.id ? { user_id: user.id } : {}),
                tipo: 'PAGAR',
                descricao: `COMBUSTÍVEL - ${item.maquina_nome} (${Number(item.litros).toLocaleString('pt-BR')} L ${getCombustivelLabel(item.tipo_combustivel)})`,
                valor,
                vencimento: toIsoDate(item.data_abastecimento) || getTodayISO(),
                data_pagamento: getTodayISO(),
                status: 'PAGO',
                categoria: 'COMBUSTÍVEL',
                origem_uuid: item.uuid,
                entidade_nome: item.posto_origem || item.maquina_nome,
                last_updated: new Date().toISOString(),
            };
            const { error: finErr } = await supabase.from('financeiro_transacoes').insert(finPayload);
            if (finErr) throw finErr;

            const { error: upErr } = await supabase
                .from('frota_abastecimentos')
                .update({ financeiro_lancado: true, last_updated: new Date().toISOString() })
                .eq('uuid', item.uuid);
            if (upErr) throw upErr;

            toast.success('Combustível lançado no Financeiro!');
            await fetchData();
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setPostingUuid(null);
        }
    };

    const handleDeleteFuel = async (item: AbastecimentoItem) => {
        if (!window.confirm(`Remover abastecimento de ${item.maquina_nome} (${formatDateBR(item.data_abastecimento)})?`)) {
            return;
        }
        const { error } = await supabase
            .from('frota_abastecimentos')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', item.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Abastecimento removido.');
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
                        Manutenção e Combustível
                    </h1>
                    <p className="text-sm text-[var(--on-surface-variant)] mt-0.5">
                        Ordens de serviço, revisões preventivas e abastecimentos integrados ao Financeiro
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={fetchData}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] hover:border-[var(--accent)] text-sm font-bold text-[var(--on-surface)] transition-colors cursor-pointer"
                        title="Atualizar dados"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                        type="button"
                        onClick={openNewFuelModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] hover:border-[var(--accent)] text-sm font-bold text-[var(--on-surface)] transition-colors cursor-pointer"
                    >
                        <Fuel className="w-4 h-4 text-[var(--accent)]" />
                        Novo Abastecimento
                    </button>
                    <button
                        type="button"
                        onClick={openNewOsModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--primary)] hover:opacity-95 text-sm font-bold text-white shadow-sm transition-opacity cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        Abrir OS
                    </button>
                </div>
            </header>

            {migrationPending && (
                <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="text-sm leading-relaxed">
                        <strong className="font-bold">Migration pendente no Supabase:</strong> aplique o arquivo{' '}
                        <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-xs">
                            supabase/migrations/20261227000005_frota_manutencao_combustivel.sql
                        </code>{' '}
                        para habilitar todas as colunas de manutenção e a tabela de abastecimentos com sigilo financeiro.
                    </div>
                </div>
            )}

            {/* KPIs */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] p-5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[var(--on-surface-variant)]">
                        <span className="text-xs font-bold uppercase tracking-wider">OS / Revisões Pendentes</span>
                        <Wrench className="w-4 h-4 text-amber-500" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {kpis.osPendentes}
                    </p>
                    <p className="text-xs text-[var(--on-surface-variant)]">Agendadas ou em andamento</p>
                </div>

                <div className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] p-5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[var(--on-surface-variant)]">
                        <span className="text-xs font-bold uppercase tracking-wider">Custo Manutenção (Mês)</span>
                        <DollarSign className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {formatCurrency(kpis.custoManutencaoMes)}
                    </p>
                    <p className="text-xs text-[var(--on-surface-variant)]">
                        {manutencoesMes.length} registro(s) em {selectedMonth}
                    </p>
                </div>

                <div className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] p-5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[var(--on-surface-variant)]">
                        <span className="text-xs font-bold uppercase tracking-wider">Litros Abastecidos (Mês)</span>
                        <Gauge className="w-4 h-4 text-sky-500" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {kpis.litrosMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L
                    </p>
                    <p className="text-xs text-[var(--on-surface-variant)]">
                        {abastecimentos.length} abastecimento(s)
                    </p>
                </div>

                <div className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] p-5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[var(--on-surface-variant)]">
                        <span className="text-xs font-bold uppercase tracking-wider">Custo Combustível (Mês)</span>
                        <Fuel className="w-4 h-4 text-emerald-500" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {formatCurrency(kpis.custoCombustivelMes)}
                    </p>
                    <p className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        Média: {kpis.precoMedioLitro > 0 ? `${formatCurrency(kpis.precoMedioLitro)}/L` : '-'}
                    </p>
                </div>
            </section>

            {/* Barra de abas e filtros */}
            <section className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] p-1 gap-1">
                    <button
                        type="button"
                        onClick={() => setActiveTab('manutencao')}
                        className={`inline-flex items-center gap-2 min-h-[38px] px-4 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                            activeTab === 'manutencao'
                                ? 'bg-[var(--primary)] text-white'
                                : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        <Wrench className="w-4 h-4" />
                        Manutenção de Máquinas
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('combustivel')}
                        className={`inline-flex items-center gap-2 min-h-[38px] px-4 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                            activeTab === 'combustivel'
                                ? 'bg-[var(--primary)] text-white'
                                : 'text-[var(--on-surface-variant)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        <Fuel className="w-4 h-4" />
                        Controle de Combustível
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
                    <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className="min-h-[40px] rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] px-3 text-sm text-[var(--on-surface)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <div className="relative flex-1 sm:w-64">
                        <Search className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar máquina, oficina, operador..."
                            className="w-full min-h-[40px] rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] pl-9 pr-3 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)]"
                        />
                    </div>
                </div>
            </section>

            {/* Conteúdo da Aba */}
            {loading ? (
                <div className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] p-12 text-center text-sm text-[var(--on-surface-variant)]">
                    Carregando registros da frota...
                </div>
            ) : activeTab === 'manutencao' ? (
                <section className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-[var(--surface)] border-b border-[var(--outline)] text-xs uppercase text-[var(--on-surface-variant)]">
                                <tr>
                                    <th className="px-4 py-3 font-bold">Data</th>
                                    <th className="px-4 py-3 font-bold">Máquina</th>
                                    <th className="px-4 py-3 font-bold">Tipo / Serviço</th>
                                    <th className="px-4 py-3 font-bold">Horímetro</th>
                                    <th className="px-4 py-3 font-bold">Oficina</th>
                                    <th className="px-4 py-3 font-bold">Status</th>
                                    <th className="px-4 py-3 font-bold text-right">Valor</th>
                                    <th className="px-4 py-3 font-bold text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--outline)]">
                                {filteredManutencoes.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="px-4 py-10 text-center text-[var(--on-surface-variant)]">
                                            Nenhuma manutenção encontrada neste mês.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredManutencoes.map((item) => {
                                        const maqName =
                                            item.maquina_nome ||
                                            (item.maquina_uuid ? maquinaByUuid.get(item.maquina_uuid)?.nome : null) ||
                                            '-';
                                        const st = getStatusMeta(item.status);
                                        return (
                                            <tr key={item.uuid} className="hover:bg-[var(--surface)]/60 transition-colors">
                                                <td className="px-4 py-3 whitespace-nowrap text-[var(--on-surface)] tabular-nums">
                                                    {formatDateBR(item.data || item.created_at)}
                                                </td>
                                                <td className="px-4 py-3 font-bold text-[var(--on-surface)]">
                                                    {maqName}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-semibold text-[var(--on-surface)]">
                                                        {item.descricao || '-'}
                                                    </div>
                                                    <div className="text-xs text-[var(--on-surface-variant)]">
                                                        {getTipoManutencaoLabel(item.tipo_manutencao)}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-[var(--on-surface-variant)] tabular-nums">
                                                    {item.horimetro_registro !== null && item.horimetro_registro !== undefined
                                                        ? `${Number(item.horimetro_registro).toLocaleString('pt-BR')} h`
                                                        : '-'}
                                                </td>
                                                <td className="px-4 py-3 text-[var(--on-surface-variant)]">
                                                    {item.fornecedor_oficina || '-'}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${st.badgeClass}`}>
                                                        {st.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-[var(--on-surface)] tabular-nums whitespace-nowrap">
                                                    {formatCurrency(Number(item.valor || 0))}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {item.financeiro_lancado ? (
                                                            <span
                                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                                                                title="Já lançado no Financeiro"
                                                            >
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                                Lançado
                                                            </span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => handlePostOsFinancial(item)}
                                                                disabled={postingUuid === item.uuid}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 text-[var(--accent)] text-xs font-bold transition-colors cursor-pointer"
                                                                title="Lançar no Financeiro"
                                                            >
                                                                <DollarSign className="w-3.5 h-3.5" />
                                                                Lançar
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditOsModal(item)}
                                                            className="p-1.5 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                                            title="Editar"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteOs(item)}
                                                            className="p-1.5 rounded-lg hover:bg-red-500/15 text-[var(--on-surface-variant)] hover:text-red-500 cursor-pointer"
                                                            title="Remover"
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
            ) : (
                <section className="rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-[var(--surface)] border-b border-[var(--outline)] text-xs uppercase text-[var(--on-surface-variant)]">
                                <tr>
                                    <th className="px-4 py-3 font-bold">Data</th>
                                    <th className="px-4 py-3 font-bold">Máquina</th>
                                    <th className="px-4 py-3 font-bold">Combustível</th>
                                    <th className="px-4 py-3 font-bold text-right">Litros</th>
                                    <th className="px-4 py-3 font-bold text-right">R$/L</th>
                                    <th className="px-4 py-3 font-bold">Operador / Posto</th>
                                    <th className="px-4 py-3 font-bold text-right">Total</th>
                                    <th className="px-4 py-3 font-bold text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--outline)]">
                                {filteredAbastecimentos.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="px-4 py-10 text-center text-[var(--on-surface-variant)]">
                                            Nenhum abastecimento registrado neste mês.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredAbastecimentos.map((item) => (
                                        <tr key={item.uuid} className="hover:bg-[var(--surface)]/60 transition-colors">
                                            <td className="px-4 py-3 whitespace-nowrap text-[var(--on-surface)] tabular-nums">
                                                {formatDateBR(item.data_abastecimento)}
                                            </td>
                                            <td className="px-4 py-3 font-bold text-[var(--on-surface)]">
                                                {item.maquina_nome}
                                            </td>
                                            <td className="px-4 py-3 text-[var(--on-surface-variant)]">
                                                {getCombustivelLabel(item.tipo_combustivel)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold text-[var(--on-surface)] tabular-nums">
                                                {Number(item.litros || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L
                                            </td>
                                            <td className="px-4 py-3 text-right text-[var(--on-surface-variant)] tabular-nums">
                                                {formatCurrency(Number(item.valor_litro || 0))}
                                            </td>
                                            <td className="px-4 py-3 text-[var(--on-surface-variant)]">
                                                <div>{item.operador_nome || '-'}</div>
                                                {item.posto_origem && (
                                                    <div className="text-xs opacity-80">{item.posto_origem}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-[var(--on-surface)] tabular-nums whitespace-nowrap">
                                                {formatCurrency(Number(item.valor_total || 0))}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {item.financeiro_lancado ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                                            Lançado
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => handlePostFuelFinancial(item)}
                                                            disabled={postingUuid === item.uuid}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 text-[var(--accent)] text-xs font-bold transition-colors cursor-pointer"
                                                            title="Lançar no Financeiro"
                                                        >
                                                            <DollarSign className="w-3.5 h-3.5" />
                                                            Lançar
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditFuelModal(item)}
                                                        className="p-1.5 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                                        title="Editar"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteFuel(item)}
                                                        className="p-1.5 rounded-lg hover:bg-red-500/15 text-[var(--on-surface-variant)] hover:text-red-500 cursor-pointer"
                                                        title="Remover"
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

            {/* Modal Manutenção */}
            {osModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="w-full max-w-xl rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--outline)]">
                            <h2 className="text-lg font-black text-[var(--on-surface)]">
                                {editingOs ? 'Editar Ordem de Manutenção' : 'Nova Ordem de Manutenção'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setOsModalOpen(false)}
                                className="p-2 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveOs} className="p-6 overflow-y-auto flex flex-col gap-4">
                            {osError && (
                                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-sm text-red-600 dark:text-red-300 font-semibold">
                                    {osError}
                                </div>
                            )}

                            {maquinas.length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Selecionar Máquina Cadastrada
                                    </label>
                                    <select
                                        value={osMaquinaUuid}
                                        onChange={(e) => handleSelectOsMachine(e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="">-- Selecionar ou digitar abaixo --</option>
                                        {maquinas.map((m) => (
                                            <option key={m.uuid} value={m.uuid}>
                                                {m.nome} {m.tipo ? `(${m.tipo})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Nome da Máquina *
                                </label>
                                <input
                                    type="text"
                                    value={osMaquinaNome}
                                    onChange={(e) => setOsMaquinaNome(formatUpperInput(e.target.value))}
                                    placeholder="EX.: TRATOR MF 4275"
                                    className={inputClass}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Tipo
                                    </label>
                                    <select
                                        value={osTipo}
                                        onChange={(e) => setOsTipo(e.target.value as TipoManutencao)}
                                        className={inputClass}
                                    >
                                        {TIPOS_MANUTENCAO.map((t) => (
                                            <option key={t.value} value={t.value}>
                                                {t.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Data *
                                    </label>
                                    <input
                                        type="date"
                                        value={osData}
                                        onChange={(e) => setOsData(e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Status
                                    </label>
                                    <select
                                        value={osStatus}
                                        onChange={(e) => setOsStatus(e.target.value as StatusManutencao)}
                                        className={inputClass}
                                    >
                                        {STATUS_MANUTENCAO.map((s) => (
                                            <option key={s.value} value={s.value}>
                                                {s.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Descrição do Serviço *
                                </label>
                                <input
                                    type="text"
                                    value={osDescricao}
                                    onChange={(e) => setOsDescricao(formatUpperInput(e.target.value))}
                                    placeholder="EX.: TROCA DE ÓLEO E FILTRO HIDRÁULICO"
                                    className={inputClass}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Horímetro (h/km)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={osHorimetro}
                                        onChange={(e) => setOsHorimetro(e.target.value)}
                                        placeholder="0"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Próx. Revisão (h/km)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={osProximaRev}
                                        onChange={(e) => setOsProximaRev(e.target.value)}
                                        placeholder="0"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Valor Total (R$)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={osValor}
                                        onChange={(e) => setOsValor(e.target.value)}
                                        placeholder="0.00"
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Oficina / Fornecedor
                                </label>
                                <input
                                    type="text"
                                    value={osOficina}
                                    onChange={(e) => setOsOficina(formatUpperInput(e.target.value))}
                                    placeholder="EX.: OFICINA CENTRAL AGRO"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Observação
                                </label>
                                <textarea
                                    rows={2}
                                    value={osObs}
                                    onChange={(e) => setOsObs(e.target.value)}
                                    placeholder="Peças trocadas, nota ou detalhes adicionais..."
                                    className={inputClass}
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setOsModalOpen(false)}
                                    className="min-h-[42px] px-4 rounded-xl border border-[var(--outline)] text-sm font-bold text-[var(--on-surface)] hover:bg-[var(--surface)] cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingOs}
                                    className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                                >
                                    {savingOs ? 'Salvando...' : editingOs ? 'Salvar Alterações' : 'Registrar OS'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Combustível */}
            {fuelModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="w-full max-w-xl rounded-2xl bg-[var(--surface-container)] border border-[var(--outline)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--outline)]">
                            <h2 className="text-lg font-black text-[var(--on-surface)]">
                                {editingFuel ? 'Editar Abastecimento' : 'Novo Abastecimento'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setFuelModalOpen(false)}
                                className="p-2 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveFuel} className="p-6 overflow-y-auto flex flex-col gap-4">
                            {fuelError && (
                                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-sm text-red-600 dark:text-red-300 font-semibold">
                                    {fuelError}
                                </div>
                            )}

                            {maquinas.length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Selecionar Máquina Cadastrada
                                    </label>
                                    <select
                                        value={fuelMaquinaUuid}
                                        onChange={(e) => handleSelectFuelMachine(e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="">-- Selecionar ou digitar abaixo --</option>
                                        {maquinas.map((m) => (
                                            <option key={m.uuid} value={m.uuid}>
                                                {m.nome} {m.tipo ? `(${m.tipo})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Nome da Máquina *
                                </label>
                                <input
                                    type="text"
                                    value={fuelMaquinaNome}
                                    onChange={(e) => setFuelMaquinaNome(formatUpperInput(e.target.value))}
                                    placeholder="EX.: TRATOR JOHN DEERE 5078E"
                                    className={inputClass}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Data *
                                    </label>
                                    <input
                                        type="date"
                                        value={fuelData}
                                        onChange={(e) => setFuelData(e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Combustível
                                    </label>
                                    <select
                                        value={fuelTipo}
                                        onChange={(e) => setFuelTipo(e.target.value as TipoCombustivel)}
                                        className={inputClass}
                                    >
                                        {COMBUSTIVEIS.map((c) => (
                                            <option key={c.value} value={c.value}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Litros *
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={fuelLitros}
                                        onChange={(e) => setFuelLitros(e.target.value)}
                                        placeholder="0.00"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Valor / Litro (R$)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.001"
                                        value={fuelValorLitro}
                                        onChange={(e) => setFuelValorLitro(e.target.value)}
                                        placeholder="0.00"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Total Estimado
                                    </label>
                                    <div className="min-h-[42px] rounded-xl bg-[var(--surface)] border border-[var(--outline)] px-3.5 py-2 flex items-center text-sm font-black text-[var(--accent)] tabular-nums">
                                        {formatCurrency(calculatedFuelTotal)}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Horímetro / KM
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={fuelHorimetro}
                                        onChange={(e) => setFuelHorimetro(e.target.value)}
                                        placeholder="0"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Operador
                                    </label>
                                    <input
                                        type="text"
                                        value={fuelOperador}
                                        onChange={(e) => setFuelOperador(formatUpperInput(e.target.value))}
                                        placeholder="EX.: JOÃO SILVA"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                        Posto / Tanque
                                    </label>
                                    <input
                                        type="text"
                                        value={fuelPosto}
                                        onChange={(e) => setFuelPosto(formatUpperInput(e.target.value))}
                                        placeholder="EX.: TANQUE INTERNO"
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[var(--on-surface-variant)] mb-1">
                                    Observação
                                </label>
                                <textarea
                                    rows={2}
                                    value={fuelObs}
                                    onChange={(e) => setFuelObs(e.target.value)}
                                    placeholder="Notas do abastecimento..."
                                    className={inputClass}
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setFuelModalOpen(false)}
                                    className="min-h-[42px] px-4 rounded-xl border border-[var(--outline)] text-sm font-bold text-[var(--on-surface)] hover:bg-[var(--surface)] cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingFuel}
                                    className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                                >
                                    {savingFuel ? 'Salvando...' : editingFuel ? 'Salvar Alterações' : 'Registrar Abastecimento'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
