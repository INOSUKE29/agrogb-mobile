import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    Box,
    Copy,
    Download,
    Pencil,
    Plus,
    QrCode,
    RefreshCw,
    Search,
    Send,
    ShieldCheck,
    Thermometer,
    Trash2,
    Warehouse,
    X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useBreadcrumbs } from '../../contexts/BreadcrumbContext';
import {
    formatUpperInput,
    normalizeUpperText,
    translateFriendlyError,
} from '../../utils/formStandard';

type SiloTipo = 'CAMARA_FRIA' | 'SILO' | 'GALPAO' | 'CLIMATIZADO';
type SiloStatus = 'ATIVO' | 'MANUTENCAO' | 'INATIVO';
type LoteStatus =
    | 'REFRIGERADO'
    | 'CLIMATIZADO'
    | 'ARMAZENADO'
    | 'EXPEDIDO'
    | 'ENTREGUE'
    | 'BLOQUEADO';

interface SiloItem {
    uuid: string;
    nome: string;
    tipo: SiloTipo;
    capacidade_maxima: number;
    unidade: string;
    temperatura_c?: number | null;
    umidade_pct?: number | null;
    status: SiloStatus;
    observacao?: string | null;
}

interface LoteItem {
    uuid: string;
    silo_uuid?: string | null;
    codigo_lote: string;
    cultura: string;
    origem_talhao: string;
    data_colheita: string;
    quantidade: number;
    unidade: string;
    status: LoteStatus;
    destino_comprador?: string | null;
    hash_sha256?: string | null;
    observacao?: string | null;
}

const SILO_TIPOS: Array<{ value: SiloTipo; label: string }> = [
    { value: 'CAMARA_FRIA', label: 'Câmara Fria' },
    { value: 'SILO', label: 'Silo' },
    { value: 'GALPAO', label: 'Galpão' },
    { value: 'CLIMATIZADO', label: 'Climatizado' },
];

const UNIDADES = ['cx', 'kg', 'sc', 't'];

const LOTE_STATUS_META: Record<LoteStatus, { label: string; className: string }> = {
    REFRIGERADO: {
        label: 'Refrigerado',
        className: 'bg-[var(--primary)]/15 text-[var(--accent)] border border-[var(--primary)]/30',
    },
    CLIMATIZADO: {
        label: 'Climatizado',
        className: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30',
    },
    ARMAZENADO: {
        label: 'Armazenado',
        className: 'bg-slate-500/15 text-[var(--on-surface)] border border-[var(--outline)]',
    },
    EXPEDIDO: {
        label: 'Expedido',
        className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30',
    },
    ENTREGUE: {
        label: 'Entregue',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
    },
    BLOQUEADO: {
        label: 'Bloqueado',
        className: 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30',
    },
};

function getTodayISO(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateBR(raw: string): string {
    if (!raw) return '-';
    const parts = raw.split('T')[0].split('-');
    if (parts.length !== 3) return raw;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function generateSuggestedCode(existingCount: number): string {
    const year = new Date().getFullYear();
    const seq = String(existingCount + 1).padStart(3, '0');
    const suffix = String(Math.floor(10 + Math.random() * 89));
    return `AGB-${year}-${seq}${suffix}`;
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

async function computeSha256Hex(payload: string): Promise<string> {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(payload);
        const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
    }
    // Fallback determinístico simples caso crypto.subtle não esteja disponível
    let h1 = 0xdeadbeef ^ payload.length;
    let h2 = 0x41c6ce57 ^ payload.length;
    for (let i = 0; i < payload.length; i++) {
        const ch = payload.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (
        (h2 >>> 0).toString(16).padStart(8, '0') +
        (h1 >>> 0).toString(16).padStart(8, '0') +
        (Math.imul(h1, 31) >>> 0).toString(16).padStart(8, '0') +
        (Math.imul(h2, 17) >>> 0).toString(16).padStart(8, '0')
    );
}

export default function SilosRastreabilidadeScreen() {
    const { user } = useAuth();
    const { setTitle, setBreadcrumbs } = useBreadcrumbs();

    const [activeTab, setActiveTab] = useState<'lotes' | 'silos'>('lotes');
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | LoteStatus>('ALL');

    const [silos, setSilos] = useState<SiloItem[]>([]);
    const [lotes, setLotes] = useState<LoteItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [migrationPending, setMigrationPending] = useState(false);

    // Modal Silo
    const [siloModalOpen, setSiloModalOpen] = useState(false);
    const [editingSilo, setEditingSilo] = useState<SiloItem | null>(null);
    const [siloNome, setSiloNome] = useState('');
    const [siloTipo, setSiloTipo] = useState<SiloTipo>('CAMARA_FRIA');
    const [siloCapacidade, setSiloCapacidade] = useState('');
    const [siloUnidade, setSiloUnidade] = useState('cx');
    const [siloTemp, setSiloTemp] = useState('');
    const [siloUmidade, setSiloUmidade] = useState('');
    const [siloStatus, setSiloStatus] = useState<SiloStatus>('ATIVO');
    const [siloObs, setSiloObs] = useState('');
    const [siloError, setSiloError] = useState('');
    const [savingSilo, setSavingSilo] = useState(false);

    // Modal Lote
    const [loteModalOpen, setLoteModalOpen] = useState(false);
    const [editingLote, setEditingLote] = useState<LoteItem | null>(null);
    const [loteCodigo, setLoteCodigo] = useState('');
    const [loteCultura, setLoteCultura] = useState('');
    const [loteOrigem, setLoteOrigem] = useState('');
    const [loteData, setLoteData] = useState(getTodayISO());
    const [loteQtd, setLoteQtd] = useState('');
    const [loteUnidade, setLoteUnidade] = useState('cx');
    const [loteSiloUuid, setLoteSiloUuid] = useState('');
    const [loteStatus, setLoteStatus] = useState<LoteStatus>('REFRIGERADO');
    const [loteDestino, setLoteDestino] = useState('');
    const [loteObs, setLoteObs] = useState('');
    const [loteError, setLoteError] = useState('');
    const [savingLote, setSavingLote] = useState(false);

    // Modal Etiqueta / Dossiê
    const [labelLote, setLabelLote] = useState<LoteItem | null>(null);

    useEffect(() => {
        setTitle('Silos e Rastreabilidade');
        setBreadcrumbs([
            { label: 'Logística e Suprimentos', path: '/dashboard/cliente' },
            { label: 'Silos e Rastreabilidade' },
        ]);
        return () => {
            setTitle('');
            setBreadcrumbs([]);
        };
    }, [setTitle, setBreadcrumbs]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [silosRes, lotesRes] = await Promise.all([
                supabase
                    .from('silos_armazenagem')
                    .select('*')
                    .eq('is_deleted', 0)
                    .order('nome', { ascending: true }),
                supabase
                    .from('lotes_rastreabilidade')
                    .select('*')
                    .eq('is_deleted', 0)
                    .order('data_colheita', { ascending: false }),
            ]);

            if (isMissingRelationError(silosRes.error) || isMissingRelationError(lotesRes.error)) {
                setMigrationPending(true);
                setSilos([]);
                setLotes([]);
                return;
            }

            setMigrationPending(false);
            if (silosRes.error) toast.error(translateFriendlyError(silosRes.error));
            if (lotesRes.error) toast.error(translateFriendlyError(lotesRes.error));

            setSilos((silosRes.data as SiloItem[]) || []);
            setLotes((lotesRes.data as LoteItem[]) || []);
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const siloByUuid = useMemo(() => {
        const map = new Map<string, SiloItem>();
        silos.forEach((s) => map.set(s.uuid, s));
        return map;
    }, [silos]);

    // Ocupação real por silo (apenas lotes ainda em armazenagem)
    const occupiedBySilo = useMemo(() => {
        const map = new Map<string, number>();
        lotes.forEach((l) => {
            if (!l.silo_uuid) return;
            if (l.status === 'EXPEDIDO' || l.status === 'ENTREGUE') return;
            map.set(l.silo_uuid, (map.get(l.silo_uuid) || 0) + Number(l.quantidade || 0));
        });
        return map;
    }, [lotes]);

    const kpis = useMemo(() => {
        const activeSilos = silos.filter((s) => s.status === 'ATIVO');
        const primaryThermal =
            activeSilos.find((s) => s.temperatura_c !== null && s.temperatura_c !== undefined) ||
            activeSilos[0] ||
            null;

        const storedLotes = lotes.filter((l) => l.status !== 'EXPEDIDO' && l.status !== 'ENTREGUE');
        const shippedCount = lotes.filter((l) => l.status === 'EXPEDIDO' || l.status === 'ENTREGUE').length;
        const totalCap = activeSilos.reduce((acc, s) => acc + Number(s.capacidade_maxima || 0), 0);
        const totalStored = storedLotes.reduce((acc, l) => acc + Number(l.quantidade || 0), 0);
        const occupancyPct = totalCap > 0 ? Math.min(100, Math.round((totalStored / totalCap) * 100)) : 0;

        return {
            primaryThermal,
            activeSilosCount: activeSilos.length,
            totalLotes: lotes.length,
            storedCount: storedLotes.length,
            shippedCount,
            totalCap,
            totalStored,
            occupancyPct,
        };
    }, [silos, lotes]);

    const filteredLotes = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return lotes.filter((l) => {
            if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
            if (!q) return true;
            const siloName = l.silo_uuid ? siloByUuid.get(l.silo_uuid)?.nome || '' : '';
            return `${l.codigo_lote} ${l.cultura} ${l.origem_talhao} ${siloName} ${l.destino_comprador || ''}`
                .toLowerCase()
                .includes(q);
        });
    }, [lotes, statusFilter, searchTerm, siloByUuid]);

    const filteredSilos = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return silos;
        return silos.filter((s) => `${s.nome} ${s.tipo} ${s.observacao || ''}`.toLowerCase().includes(q));
    }, [silos, searchTerm]);

    // ── Handlers: Silo ──
    const openNewSiloModal = () => {
        setEditingSilo(null);
        setSiloNome('');
        setSiloTipo('CAMARA_FRIA');
        setSiloCapacidade('');
        setSiloUnidade('cx');
        setSiloTemp('');
        setSiloUmidade('');
        setSiloStatus('ATIVO');
        setSiloObs('');
        setSiloError('');
        setSiloModalOpen(true);
    };

    const openEditSiloModal = (s: SiloItem) => {
        setEditingSilo(s);
        setSiloNome(s.nome);
        setSiloTipo(s.tipo);
        setSiloCapacidade(String(s.capacidade_maxima ?? 0));
        setSiloUnidade(s.unidade || 'cx');
        setSiloTemp(s.temperatura_c !== null && s.temperatura_c !== undefined ? String(s.temperatura_c) : '');
        setSiloUmidade(s.umidade_pct !== null && s.umidade_pct !== undefined ? String(s.umidade_pct) : '');
        setSiloStatus(s.status);
        setSiloObs(s.observacao || '');
        setSiloError('');
        setSiloModalOpen(true);
    };

    const handleSaveSilo = async (e: React.FormEvent) => {
        e.preventDefault();
        setSiloError('');

        const cleanNome = normalizeUpperText(siloNome);
        if (cleanNome.length < 2) {
            setSiloError('Informe o nome da unidade (ex.: CÂMARA FRIA 01).');
            return;
        }
        const capNum = Number(String(siloCapacidade || '0').replace(',', '.'));
        if (!Number.isFinite(capNum) || capNum < 0) {
            setSiloError('Informe uma capacidade máxima válida.');
            return;
        }
        const tempNum = siloTemp.trim() ? Number(siloTemp.replace(',', '.')) : null;
        if (tempNum !== null && !Number.isFinite(tempNum)) {
            setSiloError('Temperatura inválida.');
            return;
        }
        const umiNum = siloUmidade.trim() ? Number(siloUmidade.replace(',', '.')) : null;
        if (umiNum !== null && (!Number.isFinite(umiNum) || umiNum < 0 || umiNum > 100)) {
            setSiloError('Umidade deve ficar entre 0% e 100%.');
            return;
        }

        const payload = {
            nome: cleanNome,
            tipo: siloTipo,
            capacidade_maxima: capNum,
            unidade: siloUnidade,
            temperatura_c: tempNum,
            umidade_pct: umiNum,
            status: siloStatus,
            observacao: siloObs.trim() || null,
            last_updated: new Date().toISOString(),
        };

        setSavingSilo(true);
        try {
            if (editingSilo) {
                const { error } = await supabase
                    .from('silos_armazenagem')
                    .update(payload)
                    .eq('uuid', editingSilo.uuid);
                if (error) throw error;
                toast.success('Unidade atualizada!');
            } else {
                const insertPayload: Record<string, unknown> = user?.id
                    ? { ...payload, user_id: user.id }
                    : payload;
                const { error } = await supabase
                    .from('silos_armazenagem')
                    .insert(insertPayload);
                if (error) throw error;
                toast.success('Unidade cadastrada!');
            }
            setSiloModalOpen(false);
            await fetchData();
        } catch (err) {
            setSiloError(translateFriendlyError(err));
        } finally {
            setSavingSilo(false);
        }
    };

    const handleDeleteSilo = async (s: SiloItem) => {
        if (!window.confirm(`Remover a unidade "${s.nome}"? Os lotes vinculados continuarão salvos.`)) return;
        const { error } = await supabase
            .from('silos_armazenagem')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', s.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Unidade removida.');
        fetchData();
    };

    // ── Handlers: Lote ──
    const openNewLoteModal = () => {
        setEditingLote(null);
        setLoteCodigo(generateSuggestedCode(lotes.length));
        setLoteCultura('');
        setLoteOrigem('');
        setLoteData(getTodayISO());
        setLoteQtd('');
        setLoteUnidade('cx');
        setLoteSiloUuid(silos.find((s) => s.status === 'ATIVO')?.uuid || '');
        setLoteStatus('REFRIGERADO');
        setLoteDestino('');
        setLoteObs('');
        setLoteError('');
        setLoteModalOpen(true);
    };

    const openEditLoteModal = (l: LoteItem) => {
        setEditingLote(l);
        setLoteCodigo(l.codigo_lote);
        setLoteCultura(l.cultura);
        setLoteOrigem(l.origem_talhao);
        setLoteData(l.data_colheita.split('T')[0]);
        setLoteQtd(String(l.quantidade ?? 0));
        setLoteUnidade(l.unidade || 'cx');
        setLoteSiloUuid(l.silo_uuid || '');
        setLoteStatus(l.status);
        setLoteDestino(l.destino_comprador || '');
        setLoteObs(l.observacao || '');
        setLoteError('');
        setLoteModalOpen(true);
    };

    const handleSaveLote = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoteError('');

        const cleanCode = loteCodigo.trim().toUpperCase();
        const cleanCultura = loteCultura.trim();
        const cleanOrigem = loteOrigem.trim();
        const qtdNum = Number(String(loteQtd || '0').replace(',', '.'));

        if (cleanCode.length < 3) {
            setLoteError('Informe um código de lote válido.');
            return;
        }
        if (cleanCultura.length < 2) {
            setLoteError('Informe a cultura/produto do lote.');
            return;
        }
        if (cleanOrigem.length < 2) {
            setLoteError('Informe o talhão ou estufa de origem.');
            return;
        }
        if (!loteData) {
            setLoteError('Informe a data de colheita.');
            return;
        }
        if (!Number.isFinite(qtdNum) || qtdNum <= 0) {
            setLoteError('A quantidade deve ser maior que zero.');
            return;
        }

        const canonicalPayload = JSON.stringify({
            codigo_lote: cleanCode,
            cultura: cleanCultura,
            origem_talhao: cleanOrigem,
            data_colheita: loteData,
            quantidade: qtdNum,
            unidade: loteUnidade,
            user_id: user?.id || '',
        });

        setSavingLote(true);
        try {
            const hashSha256 = await computeSha256Hex(canonicalPayload);
            const payload = {
                silo_uuid: loteSiloUuid || null,
                codigo_lote: cleanCode,
                cultura: cleanCultura,
                origem_talhao: cleanOrigem,
                data_colheita: loteData,
                quantidade: qtdNum,
                unidade: loteUnidade,
                status: loteStatus,
                destino_comprador: loteDestino.trim() || null,
                hash_sha256: hashSha256,
                observacao: loteObs.trim() || null,
                last_updated: new Date().toISOString(),
            };

            if (editingLote) {
                const { error } = await supabase
                    .from('lotes_rastreabilidade')
                    .update(payload)
                    .eq('uuid', editingLote.uuid);
                if (error) throw error;
                toast.success('Lote atualizado e selo SHA-256 recalculado!');
            } else {
                const insertPayload: Record<string, unknown> = user?.id
                    ? { ...payload, user_id: user.id }
                    : payload;
                const { error } = await supabase
                    .from('lotes_rastreabilidade')
                    .insert(insertPayload);
                if (error) throw error;
                toast.success('Lote rastreável criado com selo SHA-256!');
            }
            setLoteModalOpen(false);
            await fetchData();
        } catch (err) {
            setLoteError(translateFriendlyError(err));
        } finally {
            setSavingLote(false);
        }
    };

    const handleMarkShipped = async (l: LoteItem) => {
        if (!window.confirm(`Marcar o lote "${l.codigo_lote}" como EXPEDIDO?`)) return;
        const { error } = await supabase
            .from('lotes_rastreabilidade')
            .update({ status: 'EXPEDIDO', last_updated: new Date().toISOString() })
            .eq('uuid', l.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success(`Lote ${l.codigo_lote} marcado como expedido!`);
        fetchData();
    };

    const handleDeleteLote = async (l: LoteItem) => {
        if (!window.confirm(`Remover o lote "${l.codigo_lote}"?`)) return;
        const { error } = await supabase
            .from('lotes_rastreabilidade')
            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
            .eq('uuid', l.uuid);
        if (error) {
            toast.error(translateFriendlyError(error));
            return;
        }
        toast.success('Lote removido.');
        fetchData();
    };

    const handleExportPdf = (l: LoteItem) => {
        try {
            const doc = new jsPDF({ unit: 'mm', format: 'a4' });
            const siloName = l.silo_uuid ? siloByUuid.get(l.silo_uuid)?.nome || 'Não vinculado' : 'Não vinculado';
            const statusLabel = LOTE_STATUS_META[l.status]?.label || l.status;

            doc.setFillColor(22, 101, 52);
            doc.rect(0, 0, 210, 34, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(20);
            doc.text('AgroGB — Etiqueta e Dossiê de Rastreabilidade', 15, 16);
            doc.setFontSize(11);
            doc.text(`Lote: ${l.codigo_lote}   •   Emitido em ${new Date().toLocaleString('pt-BR')}`, 15, 25);

            doc.setTextColor(15, 23, 42);
            doc.setFontSize(13);
            doc.text('Dados de Origem e Armazenagem', 15, 48);

            doc.setFontSize(11);
            const rows: Array<[string, string]> = [
                ['Código do Lote', l.codigo_lote],
                ['Cultura / Produto', l.cultura],
                ['Origem / Talhão', l.origem_talhao],
                ['Data da Colheita', formatDateBR(l.data_colheita)],
                ['Quantidade', `${Number(l.quantidade).toLocaleString('pt-BR')} ${l.unidade}`],
                ['Unidade de Armazenagem', siloName],
                ['Status', statusLabel],
                ['Destino / Comprador', l.destino_comprador || '-'],
                ['Observação', l.observacao || '-'],
            ];

            let y = 58;
            rows.forEach(([label, val]) => {
                doc.setFont('helvetica', 'bold');
                doc.text(`${label}:`, 15, y);
                doc.setFont('helvetica', 'normal');
                doc.text(val, 72, y);
                y += 9;
            });

            doc.setDrawColor(203, 213, 225);
            doc.line(15, y + 4, 195, y + 4);
            y += 14;

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.text('Selo de Integridade Criptográfica (SHA-256)', 15, y);
            y += 8;
            doc.setFont('courier', 'normal');
            doc.setFontSize(9.5);
            doc.text(l.hash_sha256 || 'Não calculado', 15, y, { maxWidth: 180 });

            doc.save(`AgroGB-Lote-${l.codigo_lote}.pdf`);
            toast.success('PDF de rastreabilidade gerado!');
        } catch (err) {
            toast.error(translateFriendlyError(err));
        }
    };

    const handleCopyText = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(`${label} copiado!`);
        } catch {
            toast.error('Não foi possível copiar para a área de transferência.');
        }
    };

    const inputClass =
        'w-full min-h-[42px] rounded-xl bg-[var(--surface)] border border-[var(--outline)] px-3.5 py-2 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]';

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto flex flex-col gap-6 animate-fade-in">
            {/* Cabeçalho */}
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-black text-[var(--on-surface)] tracking-tight">
                        Silos, Câmaras Frias e Rastreabilidade
                    </h1>
                    <p className="text-sm text-[var(--on-surface-variant)] mt-0.5">
                        Controle térmico, capacidade de armazenagem e origem certificada por lote (SHA-256)
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={openNewSiloModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] hover:border-[var(--accent)] text-sm font-bold text-[var(--on-surface)] transition-colors cursor-pointer"
                    >
                        <Warehouse className="w-4 h-4 text-[var(--accent)]" />
                        Novo Silo / Câmara
                    </button>
                    <button
                        type="button"
                        onClick={openNewLoteModal}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-sm font-bold transition-all cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        Novo Lote Rastreável
                    </button>
                </div>
            </header>

            {migrationPending && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="text-sm text-[var(--on-surface)]">
                        <p className="font-bold">Migration pendente no Supabase</p>
                        <p className="text-xs text-[var(--on-surface-variant)] mt-0.5">
                            Aplique o arquivo <code>supabase/migrations/20261227000004_silos_rastreabilidade.sql</code> no Supabase para ativar o salvamento de silos e lotes rastreáveis.
                        </p>
                    </div>
                </div>
            )}

            {/* KPIs reais */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            {kpis.primaryThermal ? kpis.primaryThermal.nome : 'Unidades Ativas'}
                        </span>
                        <Thermometer className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--accent)] tabular-nums">
                        {kpis.primaryThermal?.temperatura_c !== null && kpis.primaryThermal?.temperatura_c !== undefined
                            ? `${Number(kpis.primaryThermal.temperatura_c).toLocaleString('pt-BR')} °C`
                            : `${kpis.activeSilosCount}`}
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {kpis.primaryThermal?.umidade_pct !== null && kpis.primaryThermal?.umidade_pct !== undefined
                            ? `Umidade relativa: ${Number(kpis.primaryThermal.umidade_pct).toLocaleString('pt-BR')}%`
                            : `${kpis.activeSilosCount} unidade(s) ativa(s)`}
                    </span>
                </article>

                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Lotes Rastreáveis
                        </span>
                        <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {kpis.totalLotes}
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {kpis.storedCount} em armazenagem • {kpis.shippedCount} expedidos
                    </span>
                </article>

                <article className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--on-surface-variant)]">
                            Capacidade Ocupada
                        </span>
                        <Box className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <p className="text-3xl font-black text-[var(--on-surface)] tabular-nums">
                        {kpis.occupancyPct}%
                    </p>
                    <span className="text-xs text-[var(--on-surface-variant)] tabular-nums">
                        {kpis.totalStored.toLocaleString('pt-BR')} / {kpis.totalCap.toLocaleString('pt-BR')} unid.
                    </span>
                </article>
            </div>

            {/* Abas e filtros */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('lotes')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            activeTab === 'lotes'
                                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                : 'bg-[var(--surface-container)] text-[var(--on-surface-variant)] border-[var(--outline)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        Lotes em Armazenagem ({lotes.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('silos')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            activeTab === 'silos'
                                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                                : 'bg-[var(--surface-container)] text-[var(--on-surface-variant)] border-[var(--outline)] hover:text-[var(--on-surface)]'
                        }`}
                    >
                        Silos e Câmaras Frias ({silos.length})
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative">
                        <Search className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar lote, cultura ou silo..."
                            className="min-h-[38px] pl-9 pr-3 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-xs text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)]"
                        />
                    </div>
                    {activeTab === 'lotes' && (
                        <select
                            aria-label="Filtrar status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | LoteStatus)}
                            className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] focus:outline-none focus:border-[var(--accent)]"
                        >
                            <option value="ALL">Todos os status</option>
                            {(Object.keys(LOTE_STATUS_META) as LoteStatus[]).map((k) => (
                                <option key={k} value={k}>{LOTE_STATUS_META[k].label}</option>
                            ))}
                        </select>
                    )}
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

            {/* Aba: Lotes */}
            {activeTab === 'lotes' && (
                <section className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--outline)] flex items-center justify-between gap-2">
                        <h2 className="text-base font-extrabold text-[var(--on-surface)]">
                            Lotes em Armazenagem
                        </h2>
                        <span className="text-xs font-semibold text-[var(--on-surface-variant)]">
                            Selo SHA-256 gerado localmente
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--outline)] text-[var(--on-surface-variant)] text-xs font-bold uppercase tracking-wider">
                                    <th className="py-3 px-5">Código do Lote</th>
                                    <th className="py-3 px-5">Cultura</th>
                                    <th className="py-3 px-5">Origem / Data</th>
                                    <th className="py-3 px-5">Armazenagem</th>
                                    <th className="py-3 px-5">Quantidade</th>
                                    <th className="py-3 px-5">Status</th>
                                    <th className="py-3 px-5 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--outline)] text-sm">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Carregando lotes...
                                        </td>
                                    </tr>
                                ) : filteredLotes.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-[var(--on-surface-variant)]">
                                            Nenhum lote rastreável encontrado. Clique em <strong>Novo Lote Rastreável</strong> para começar.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredLotes.map((l) => {
                                        const meta = LOTE_STATUS_META[l.status] || LOTE_STATUS_META.ARMAZENADO;
                                        const siloName = l.silo_uuid ? siloByUuid.get(l.silo_uuid)?.nome || '-' : '-';
                                        const canShip = l.status !== 'EXPEDIDO' && l.status !== 'ENTREGUE' && l.status !== 'BLOQUEADO';
                                        return (
                                            <tr key={l.uuid} className="hover:bg-[var(--surface)]/50 transition-colors">
                                                <td className="py-3.5 px-5 font-bold text-[var(--accent)] tabular-nums whitespace-nowrap">
                                                    #{l.codigo_lote}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] font-semibold">
                                                    {l.cultura}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface-variant)]">
                                                    {l.origem_talhao} • <span className="tabular-nums">{formatDateBR(l.data_colheita)}</span>
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface-variant)]">
                                                    {siloName}
                                                </td>
                                                <td className="py-3.5 px-5 text-[var(--on-surface)] font-bold tabular-nums whitespace-nowrap">
                                                    {Number(l.quantidade).toLocaleString('pt-BR')} {l.unidade}
                                                </td>
                                                <td className="py-3.5 px-5">
                                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${meta.className}`}>
                                                        {meta.label}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-5">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setLabelLote(l)}
                                                            title="Ver etiqueta e baixar PDF"
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--accent)] text-xs font-bold hover:opacity-90 cursor-pointer"
                                                        >
                                                            <QrCode className="w-3.5 h-3.5" />
                                                            Etiqueta
                                                        </button>
                                                        {canShip && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMarkShipped(l)}
                                                                title="Marcar como expedido"
                                                                className="p-1.5 rounded-lg hover:bg-sky-500/10 text-[var(--on-surface-variant)] hover:text-sky-500 cursor-pointer"
                                                            >
                                                                <Send className="w-4 h-4" />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditLoteModal(l)}
                                                            aria-label="Editar lote"
                                                            className="p-1.5 rounded-lg hover:bg-[var(--surface)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteLote(l)}
                                                            aria-label="Excluir lote"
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

            {/* Aba: Silos e Câmaras */}
            {activeTab === 'silos' && (
                <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {loading ? (
                        <div className="md:col-span-2 lg:col-span-3 py-10 text-center text-[var(--on-surface-variant)]">
                            Carregando unidades...
                        </div>
                    ) : filteredSilos.length === 0 ? (
                        <div className="md:col-span-2 lg:col-span-3 bg-[var(--surface-container)] border border-dashed border-[var(--outline)] rounded-2xl py-12 text-center text-[var(--on-surface-variant)]">
                            Nenhum silo ou câmara fria cadastrado. Clique em <strong>Novo Silo / Câmara</strong>.
                        </div>
                    ) : (
                        filteredSilos.map((s) => {
                            const used = occupiedBySilo.get(s.uuid) || 0;
                            const cap = Number(s.capacidade_maxima || 0);
                            const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
                            const tipoLabel = SILO_TIPOS.find((t) => t.value === s.tipo)?.label || s.tipo;
                            return (
                                <article
                                    key={s.uuid}
                                    className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col gap-4"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="text-xs font-bold uppercase text-[var(--accent)]">
                                                {tipoLabel}
                                            </span>
                                            <h3 className="text-lg font-extrabold text-[var(--on-surface)] mt-0.5">
                                                {s.nome}
                                            </h3>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--surface)] border border-[var(--outline)] text-[var(--on-surface-variant)]">
                                            {s.status}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 text-xs">
                                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3">
                                            <span className="text-[var(--on-surface-variant)] block">Temperatura</span>
                                            <span className="text-base font-black text-[var(--on-surface)] tabular-nums">
                                                {s.temperatura_c !== null && s.temperatura_c !== undefined
                                                    ? `${Number(s.temperatura_c).toLocaleString('pt-BR')} °C`
                                                    : '-'}
                                            </span>
                                        </div>
                                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3">
                                            <span className="text-[var(--on-surface-variant)] block">Umidade</span>
                                            <span className="text-base font-black text-[var(--on-surface)] tabular-nums">
                                                {s.umidade_pct !== null && s.umidade_pct !== undefined
                                                    ? `${Number(s.umidade_pct).toLocaleString('pt-BR')}% UR`
                                                    : '-'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between text-xs font-semibold">
                                            <span className="text-[var(--on-surface-variant)]">Ocupação</span>
                                            <span className="text-[var(--on-surface)] tabular-nums">
                                                {used.toLocaleString('pt-BR')} / {cap.toLocaleString('pt-BR')} {s.unidade} ({pct}%)
                                            </span>
                                        </div>
                                        <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--outline)]">
                                            <div
                                                className="h-full bg-[var(--primary)] transition-all"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end gap-2 pt-2 border-t border-[var(--outline)]">
                                        <button
                                            type="button"
                                            onClick={() => openEditSiloModal(s)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] hover:border-[var(--accent)] cursor-pointer"
                                        >
                                            <Pencil className="w-3.5 h-3.5" />
                                            Editar / Leitura
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteSilo(s)}
                                            aria-label="Excluir unidade"
                                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--on-surface-variant)] hover:text-red-500 cursor-pointer"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </article>
                            );
                        })
                    )}
                </section>
            )}

            {/* Modal: Novo/Editar Silo */}
            {siloModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 flex flex-col gap-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-extrabold text-[var(--on-surface)]">
                                {editingSilo ? 'Editar Silo / Câmara' : 'Novo Silo / Câmara Fria'}
                            </h3>
                            <button type="button" onClick={() => setSiloModalOpen(false)} className="p-1.5 text-[var(--on-surface-variant)] cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {siloError && (
                            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-red-600 dark:text-red-400">
                                {siloError}
                            </div>
                        )}

                        <form onSubmit={handleSaveSilo} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Nome da unidade *</label>
                                <input
                                    type="text"
                                    value={siloNome}
                                    onChange={(e) => setSiloNome(formatUpperInput(e.target.value))}
                                    placeholder="EX.: CÂMARA FRIA 01"
                                    className={inputClass}
                                    required
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Tipo</label>
                                <select value={siloTipo} onChange={(e) => setSiloTipo(e.target.value as SiloTipo)} className={inputClass}>
                                    {SILO_TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Status</label>
                                <select value={siloStatus} onChange={(e) => setSiloStatus(e.target.value as SiloStatus)} className={inputClass}>
                                    <option value="ATIVO">Ativo</option>
                                    <option value="MANUTENCAO">Manutenção</option>
                                    <option value="INATIVO">Inativo</option>
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Capacidade máxima</label>
                                <input type="number" step="0.01" min="0" value={siloCapacidade} onChange={(e) => setSiloCapacidade(e.target.value)} placeholder="540" className={`${inputClass} tabular-nums`} />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Unidade</label>
                                <select value={siloUnidade} onChange={(e) => setSiloUnidade(e.target.value)} className={inputClass}>
                                    {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Temperatura (°C)</label>
                                <input type="number" step="0.1" value={siloTemp} onChange={(e) => setSiloTemp(e.target.value)} placeholder="4.2" className={`${inputClass} tabular-nums`} />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Umidade (% UR)</label>
                                <input type="number" step="1" min="0" max="100" value={siloUmidade} onChange={(e) => setSiloUmidade(e.target.value)} placeholder="85" className={`${inputClass} tabular-nums`} />
                            </div>

                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Observação (opcional)</label>
                                <input type="text" value={siloObs} onChange={(e) => setSiloObs(e.target.value)} placeholder="Ex.: Revisão de vedação agendada" className={inputClass} />
                            </div>

                            <div className="sm:col-span-2 flex justify-end gap-2.5 pt-1">
                                <button type="button" onClick={() => setSiloModalOpen(false)} className="min-h-[42px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] cursor-pointer">
                                    Cancelar
                                </button>
                                <button type="submit" disabled={savingSilo} className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-60">
                                    {savingSilo ? 'Salvando...' : editingSilo ? 'Atualizar' : 'Cadastrar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Novo/Editar Lote */}
            {loteModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 flex flex-col gap-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-extrabold text-[var(--on-surface)]">
                                {editingLote ? 'Editar Lote' : 'Novo Lote Rastreável'}
                            </h3>
                            <button type="button" onClick={() => setLoteModalOpen(false)} className="p-1.5 text-[var(--on-surface-variant)] cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {loteError && (
                            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-red-600 dark:text-red-400">
                                {loteError}
                            </div>
                        )}

                        <form onSubmit={handleSaveLote} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Código do lote *</label>
                                <input type="text" value={loteCodigo} onChange={(e) => setLoteCodigo(e.target.value.toUpperCase())} className={`${inputClass} tabular-nums`} required />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Data de colheita *</label>
                                <input type="date" value={loteData} onChange={(e) => setLoteData(e.target.value)} className={`${inputClass} tabular-nums`} required />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Cultura / Produto *</label>
                                <input type="text" value={loteCultura} onChange={(e) => setLoteCultura(e.target.value)} placeholder="Ex.: Morango San Andreas" className={inputClass} required />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Origem / Talhão *</label>
                                <input type="text" value={loteOrigem} onChange={(e) => setLoteOrigem(e.target.value)} placeholder="Ex.: Estufa 01" className={inputClass} required />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-[var(--on-surface)]">Qtd. *</label>
                                    <input type="number" step="0.01" min="0.01" value={loteQtd} onChange={(e) => setLoteQtd(e.target.value)} placeholder="240" className={`${inputClass} tabular-nums`} required />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-[var(--on-surface)]">Unid.</label>
                                    <select value={loteUnidade} onChange={(e) => setLoteUnidade(e.target.value)} className={inputClass}>
                                        {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Silo / Câmara</label>
                                <select value={loteSiloUuid} onChange={(e) => setLoteSiloUuid(e.target.value)} className={inputClass}>
                                    <option value="">Sem vínculo</option>
                                    {silos.map((s) => <option key={s.uuid} value={s.uuid}>{s.nome}</option>)}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Status</label>
                                <select value={loteStatus} onChange={(e) => setLoteStatus(e.target.value as LoteStatus)} className={inputClass}>
                                    {(Object.keys(LOTE_STATUS_META) as LoteStatus[]).map((k) => (
                                        <option key={k} value={k}>{LOTE_STATUS_META[k].label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Destino / Comprador</label>
                                <input type="text" value={loteDestino} onChange={(e) => setLoteDestino(e.target.value)} placeholder="Opcional" className={inputClass} />
                            </div>

                            <div className="sm:col-span-2 flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-[var(--on-surface)]">Observação (opcional)</label>
                                <input type="text" value={loteObs} onChange={(e) => setLoteObs(e.target.value)} placeholder="Ex.: Classificação Extra A" className={inputClass} />
                            </div>

                            <div className="sm:col-span-2 flex justify-end gap-2.5 pt-1">
                                <button type="button" onClick={() => setLoteModalOpen(false)} className="min-h-[42px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] cursor-pointer">
                                    Cancelar
                                </button>
                                <button type="submit" disabled={savingLote} className="min-h-[42px] px-5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-60">
                                    {savingLote ? 'Gerando selo...' : editingLote ? 'Atualizar lote' : 'Criar lote com selo'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Etiqueta & Dossiê de Rastreabilidade */}
            {labelLote && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 flex flex-col gap-4 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-extrabold text-[var(--on-surface)]">
                                Etiqueta de Rastreabilidade
                            </h3>
                            <button type="button" onClick={() => setLabelLote(null)} className="p-1.5 text-[var(--on-surface-variant)] cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--outline)] p-5 flex flex-col gap-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase text-[var(--accent)]">AgroGB Certificado</span>
                                <span className="text-xs font-bold text-[var(--on-surface-variant)] tabular-nums">
                                    {formatDateBR(labelLote.data_colheita)}
                                </span>
                            </div>
                            <p className="text-2xl font-black text-[var(--on-surface)] tabular-nums">
                                #{labelLote.codigo_lote}
                            </p>
                            <p className="text-sm font-bold text-[var(--on-surface)]">{labelLote.cultura}</p>
                            <p className="text-xs text-[var(--on-surface-variant)]">
                                Origem: {labelLote.origem_talhao} • {Number(labelLote.quantidade).toLocaleString('pt-BR')} {labelLote.unidade}
                            </p>
                            <div className="pt-2 border-t border-[var(--outline)]">
                                <span className="text-[11px] font-bold uppercase text-[var(--on-surface-variant)] block mb-1">
                                    Selo de Integridade SHA-256
                                </span>
                                <p className="text-[11px] font-mono break-all text-[var(--on-surface)] bg-[var(--surface-container)] border border-[var(--outline)] rounded-lg p-2">
                                    {labelLote.hash_sha256 || 'Não calculado'}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => handleCopyText(labelLote.hash_sha256 || labelLote.codigo_lote, 'Selo SHA-256')}
                                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl bg-[var(--surface)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface)] hover:border-[var(--accent)] cursor-pointer"
                            >
                                <Copy className="w-4 h-4" />
                                Copiar selo
                            </button>
                            <button
                                type="button"
                                onClick={() => handleExportPdf(labelLote)}
                                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer"
                            >
                                <Download className="w-4 h-4" />
                                Baixar PDF
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
