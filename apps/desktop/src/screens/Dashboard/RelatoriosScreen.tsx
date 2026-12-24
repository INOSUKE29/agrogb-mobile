import { useState, useMemo, useEffect } from 'react';
import {
    FileText,
    Download,
    Calendar,
    BarChart2,
    DollarSign,
    Package,
    CheckCircle2,
    AlertCircle,
    FileSpreadsheet,
    TrendingUp,
    TrendingDown,
    RefreshCw,
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    Legend,
} from 'recharts';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { isAgronomoRole } from '@agrogb/types';
import {
    FinancialReportsService,
    type ReportModuleId,
    type FinancialDREResult,
    type OperationalReportResult,
} from '../../services/FinancialReportsService';

const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const getDefaultRange = () => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 90);
    return {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
    };
};

export default function RelatoriosScreen() {
    const { user, role, clientOverrideId } = useAuth();
    const isAgronomo = isAgronomoRole(role);

    const reports = useMemo(() => {
        const all = [
            {
                id: 'finance' as ReportModuleId,
                title: 'Balanço Financeiro (DRE V2)',
                icon: DollarSign,
                desc: 'Fluxo de caixa real, DRE consolidado, margem e custos operacionais.',
            },
            {
                id: 'production' as ReportModuleId,
                title: 'Produtividade por Talhão',
                icon: BarChart2,
                desc: 'Mapa de colheita e rendimento registrado no período.',
            },
            {
                id: 'inventory' as ReportModuleId,
                title: 'Inventário de Insumos',
                icon: Package,
                desc: 'Estoque atual, saldos e níveis mínimos.',
            },
            {
                id: 'agronomic' as ReportModuleId,
                title: 'Caderno Agrícola',
                icon: FileText,
                desc: 'Histórico real de aplicações e manejos de campo.',
            },
        ];
        return isAgronomo ? all.filter((r) => r.id !== 'finance') : all;
    }, [isAgronomo]);

    const [selectedReport, setSelectedReport] = useState<ReportModuleId>(
        isAgronomo ? 'production' : 'finance'
    );
    const [dateRange, setDateRange] = useState(getDefaultRange);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const [dreData, setDreData] = useState<FinancialDREResult | null>(null);
    const [opData, setOpData] = useState<OperationalReportResult | null>(null);

    useEffect(() => {
        if (isAgronomo && selectedReport === 'finance') {
            setSelectedReport('production');
            setDreData(null);
        }
    }, [isAgronomo, selectedReport]);

    const isValid = Boolean(
        selectedReport && dateRange.start && dateRange.end && dateRange.start <= dateRange.end
    );

    const handleLoadReport = async () => {
        if (!isValid) return;
        setIsLoading(true);
        setErrorMsg(null);
        setSuccessMsg(null);

        try {
            if (selectedReport === 'finance') {
                const result = await FinancialReportsService.fetchFinancialDRE(
                    dateRange.start,
                    dateRange.end,
                    role
                );
                setDreData(result);
                setOpData(null);
                setSuccessMsg(`DRE consolidado com ${result.entries.length} lançamento(s) reais.`);
            } else {
                const targetUserId = clientOverrideId || (isAgronomo ? null : user?.id || null);
                const result = await FinancialReportsService.fetchOperationalReport(
                    selectedReport,
                    dateRange.start,
                    dateRange.end,
                    targetUserId
                );
                setOpData(result);
                setDreData(null);
                setSuccessMsg(`Relatório carregado com ${result.totalCount} registro(s).`);
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Falha ao consultar dados no Supabase.';
            setErrorMsg(msg);
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleExportPDF = () => {
        if (selectedReport === 'finance' && dreData) {
            FinancialReportsService.exportDREToPDF(dreData, dateRange.start, dateRange.end);
            toast.success('PDF do DRE exportado!');
            return;
        }
        if (opData) {
            FinancialReportsService.exportOperationalToPDF(opData, dateRange.start, dateRange.end);
            toast.success('PDF operacional exportado!');
            return;
        }
        toast.error('Gere a prévia do relatório antes de exportar.');
    };

    const handleExportExcel = () => {
        if (selectedReport === 'finance' && dreData) {
            FinancialReportsService.exportDREToExcel(dreData, dateRange.start, dateRange.end);
            toast.success('Planilha Excel (.xlsx) do DRE exportada!');
            return;
        }
        if (opData) {
            FinancialReportsService.exportOperationalToExcel(opData, dateRange.start, dateRange.end);
            toast.success('Planilha Excel (.xlsx) exportada!');
            return;
        }
        toast.error('Gere a prévia do relatório antes de exportar.');
    };

    const hasLoadedData =
        (selectedReport === 'finance' && Boolean(dreData)) ||
        (selectedReport !== 'finance' && Boolean(opData));

    return (
        <div className="animate-fade-in pb-12 max-w-7xl mx-auto space-y-8">
            {/* HERO SECTION */}
            <div className="relative rounded-3xl overflow-hidden border border-[var(--color-border)] shadow-xl group">
                <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-105">
                    <img
                        src="./hero_reports.png"
                        alt="Data Analytics Background"
                        className="w-full h-full object-cover opacity-80 dark:opacity-50 mix-blend-overlay"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-background)] via-[var(--color-background)]/90 to-transparent" />
                </div>

                <div className="relative z-10 p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-500 text-sm font-bold mb-4 backdrop-blur-md">
                            <BarChart2 className="w-4 h-4" /> Relatórios Gerenciais e Operacionais
                        </div>
                        <h1 className="text-3xl md:text-4xl font-black text-[var(--color-foreground)] tracking-tight mb-3">
                            Central de Relatórios
                        </h1>
                        <p className="text-[var(--color-muted)] text-base">
                            Consulte DRE consolidado, produtividade, estoque e caderno agrícola diretamente do banco oficial e exporte em PDF ou Excel (.xlsx).
                        </p>
                    </div>
                </div>
            </div>

            {/* 12-COLUMN GRID LAYOUT */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* CONFIGURAÇÃO DO RELATÓRIO (8 Colunas) */}
                <div className="lg:col-span-8 flex flex-col gap-6">
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Selecione o Módulo</h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {reports.map((report) => {
                            const Icon = report.icon;
                            const isSelected = selectedReport === report.id;
                            return (
                                <button
                                    key={report.id}
                                    onClick={() => {
                                        setSelectedReport(report.id);
                                        setSuccessMsg(null);
                                        setErrorMsg(null);
                                    }}
                                    className={`text-left p-6 rounded-2xl transition-all duration-200 border ${
                                        isSelected
                                            ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] shadow-md ring-2 ring-[var(--color-primary)] ring-offset-2 ring-offset-[var(--color-background)]'
                                            : 'bg-[var(--color-card)] border-[var(--color-border)] hover:border-[var(--color-primary)]/50 hover:shadow-lg'
                                    }`}
                                >
                                    <div
                                        className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${
                                            isSelected
                                                ? 'bg-[var(--color-primary)] text-white shadow-lg shadow-[var(--color-primary)]/30'
                                                : 'bg-gray-100 dark:bg-white/5 text-[var(--color-muted)]'
                                        }`}
                                    >
                                        <Icon className="w-6 h-6" />
                                    </div>
                                    <h3
                                        className={`text-lg font-bold mb-1 ${
                                            isSelected ? 'text-[var(--color-primary)]' : 'text-[var(--color-foreground)]'
                                        }`}
                                    >
                                        {report.title}
                                    </h3>
                                    <p className="text-sm text-[var(--color-muted)] leading-relaxed">{report.desc}</p>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* PAINEL DE PARÂMETROS E EXPORTAÇÃO (4 Colunas) */}
                <div className="lg:col-span-4">
                    <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-3xl p-6 sticky top-8 shadow-xl space-y-5">
                        <h3 className="text-xl font-bold text-[var(--color-foreground)] border-b border-[var(--color-border)] pb-3">
                            Parâmetros do Período
                        </h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-semibold text-[var(--color-muted)] mb-2">
                                    Data Inicial
                                </label>
                                <div className="relative">
                                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-muted)]" />
                                    <input
                                        type="date"
                                        value={dateRange.start}
                                        onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-foreground)] rounded-xl pl-10 pr-4 py-3 focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold text-[var(--color-muted)] mb-2">
                                    Data Final
                                </label>
                                <div className="relative">
                                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--color-muted)]" />
                                    <input
                                        type="date"
                                        value={dateRange.end}
                                        onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                                        className="w-full bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-foreground)] rounded-xl pl-10 pr-4 py-3 focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    />
                                </div>
                                {dateRange.start && dateRange.end && dateRange.start > dateRange.end && (
                                    <p className="text-red-500 text-xs mt-2 flex items-center gap-1 font-medium">
                                        <AlertCircle className="w-3 h-3" /> A data final deve ser maior que a inicial.
                                    </p>
                                )}
                            </div>
                        </div>

                        {errorMsg && (
                            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-sm flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <p>{errorMsg}</p>
                            </div>
                        )}

                        {successMsg && (
                            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-500 text-sm flex items-start gap-2">
                                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                                <p>{successMsg}</p>
                            </div>
                        )}

                        <button
                            onClick={handleLoadReport}
                            disabled={!isValid || isLoading}
                            className={`w-full py-3.5 px-5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
                                isValid && !isLoading
                                    ? 'bg-[var(--color-primary)] text-white shadow-lg hover:opacity-95'
                                    : 'bg-gray-200 dark:bg-white/5 text-gray-400 cursor-not-allowed'
                            }`}
                        >
                            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
                            <span>{isLoading ? 'Consultando Supabase...' : 'Gerar Relatório Real'}</span>
                        </button>

                        {hasLoadedData && (
                            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border)]">
                                <button
                                    onClick={handleExportPDF}
                                    className="py-3 px-4 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-2 transition-all"
                                >
                                    <Download className="w-4 h-4" />
                                    PDF
                                </button>
                                <button
                                    onClick={handleExportExcel}
                                    className="py-3 px-4 rounded-xl font-bold text-sm bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-primary)] text-[var(--color-foreground)] flex items-center justify-center gap-2 transition-all"
                                >
                                    <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                                    Excel
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* RESULTADO DRE V2 */}
            {selectedReport === 'finance' && dreData && !isAgronomo && (
                <div className="space-y-6 animate-fade-in">
                    {/* KPIs DRE */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5">
                            <div className="flex items-center justify-between text-emerald-500 mb-2">
                                <span className="text-xs font-bold uppercase">Receita Bruta</span>
                                <TrendingUp className="w-4 h-4" />
                            </div>
                            <p className="text-2xl font-black text-[var(--color-foreground)]">
                                {formatBRL(dreData.receitaBruta)}
                            </p>
                        </div>

                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5">
                            <div className="flex items-center justify-between text-red-500 mb-2">
                                <span className="text-xs font-bold uppercase">Despesas Totais</span>
                                <TrendingDown className="w-4 h-4" />
                            </div>
                            <p className="text-2xl font-black text-[var(--color-foreground)]">
                                {formatBRL(dreData.totalDespesas)}
                            </p>
                            <p className="text-xs text-[var(--color-muted)] mt-1">
                                Compras: {formatBRL(dreData.custoCompras)} • Oper.: {formatBRL(dreData.despesasOperacionais)}
                            </p>
                        </div>

                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5">
                            <div className="flex items-center justify-between text-blue-500 mb-2">
                                <span className="text-xs font-bold uppercase">Resultado Líquido (DRE)</span>
                                <DollarSign className="w-4 h-4" />
                            </div>
                            <p
                                className={`text-2xl font-black ${
                                    dreData.resultadoLiquido >= 0 ? 'text-emerald-500' : 'text-red-500'
                                }`}
                            >
                                {formatBRL(dreData.resultadoLiquido)}
                            </p>
                        </div>

                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5">
                            <div className="flex items-center justify-between text-amber-500 mb-2">
                                <span className="text-xs font-bold uppercase">Margem Líquida</span>
                                <BarChart2 className="w-4 h-4" />
                            </div>
                            <p className="text-2xl font-black text-[var(--color-foreground)]">
                                {dreData.margemPercentual}%
                            </p>
                        </div>
                    </div>

                    {/* GRÁFICO MENSAL + CATEGORIAS */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-8 bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-6">
                            <h3 className="text-lg font-bold text-[var(--color-foreground)] mb-4">
                                Evolução Mensal (Receitas x Despesas)
                            </h3>
                            {dreData.monthlySeries.length === 0 ? (
                                <p className="text-sm text-[var(--color-muted)] py-12 text-center">
                                    Nenhum lançamento encontrado neste período.
                                </p>
                            ) : (
                                <div className="h-72 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={dreData.monthlySeries}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                                            <XAxis dataKey="month" stroke="#94A3B8" fontSize={12} />
                                            <YAxis stroke="#94A3B8" fontSize={12} />
                                            <Tooltip
                                                formatter={(value: unknown) => formatBRL(Number(value || 0))}
                                                contentStyle={{
                                                    backgroundColor: '#0F172A',
                                                    borderColor: '#334155',
                                                    borderRadius: 12,
                                                    color: '#FFF',
                                                }}
                                            />
                                            <Legend />
                                            <Bar dataKey="receitas" name="Receitas" fill="#10B981" radius={[6, 6, 0, 0]} />
                                            <Bar dataKey="despesas" name="Despesas" fill="#EF4444" radius={[6, 6, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="lg:col-span-4 bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-6">
                            <h3 className="text-lg font-bold text-[var(--color-foreground)] mb-4">
                                Despesas por Categoria
                            </h3>
                            {dreData.categories.length === 0 ? (
                                <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                                    Sem despesas registradas no período.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {dreData.categories.map((cat) => {
                                        const pct =
                                            dreData.totalDespesas > 0
                                                ? Math.round((cat.valor / dreData.totalDespesas) * 100)
                                                : 0;
                                        return (
                                            <div key={cat.categoria} className="space-y-1">
                                                <div className="flex justify-between text-sm">
                                                    <span className="font-semibold text-[var(--color-foreground)] truncate pr-2">
                                                        {cat.categoria}
                                                    </span>
                                                    <span className="font-bold text-[var(--color-muted)] shrink-0">
                                                        {formatBRL(cat.valor)} ({pct}%)
                                                    </span>
                                                </div>
                                                <div className="h-2 bg-[var(--color-background)] rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-emerald-500 rounded-full"
                                                        style={{ width: `${Math.min(100, pct)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* TABELA DE LANÇAMENTOS */}
                    <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-6 overflow-x-auto">
                        <h3 className="text-lg font-bold text-[var(--color-foreground)] mb-4">
                            Lançamentos Consolidados ({dreData.entries.length})
                        </h3>
                        {dreData.entries.length === 0 ? (
                            <p className="text-sm text-[var(--color-muted)] py-6 text-center">
                                Nenhum lançamento financeiro no período selecionado.
                            </p>
                        ) : (
                            <table className="w-full text-sm text-left">
                                <thead>
                                    <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] uppercase text-xs">
                                        <th className="py-3 pr-4">Data</th>
                                        <th className="py-3 pr-4">Origem</th>
                                        <th className="py-3 pr-4">Categoria</th>
                                        <th className="py-3 pr-4">Descrição</th>
                                        <th className="py-3 text-right">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {dreData.entries.slice(0, 50).map((entry, idx) => (
                                        <tr key={`${entry.data}-${idx}`} className="border-b border-[var(--color-border)]/50">
                                            <td className="py-3 pr-4 font-mono text-xs">{entry.data}</td>
                                            <td className="py-3 pr-4 font-semibold">{entry.origem}</td>
                                            <td className="py-3 pr-4">{entry.categoria}</td>
                                            <td className="py-3 pr-4 text-[var(--color-muted)]">{entry.descricao}</td>
                                            <td
                                                className={`py-3 text-right font-bold ${
                                                    entry.tipo === 'RECEITA' ? 'text-emerald-500' : 'text-red-500'
                                                }`}
                                            >
                                                {entry.tipo === 'RECEITA' ? '+' : '-'} {formatBRL(entry.valor)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {/* RESULTADO OPERACIONAL (PRODUÇÃO / ESTOQUE / CADERNO) */}
            {selectedReport !== 'finance' && opData && (
                <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-6 overflow-x-auto animate-fade-in">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-[var(--color-foreground)]">
                            {opData.title} ({opData.totalCount})
                        </h3>
                    </div>
                    {opData.rows.length === 0 ? (
                        <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                            Nenhum registro encontrado para o período selecionado.
                        </p>
                    ) : (
                        <table className="w-full text-sm text-left">
                            <thead>
                                <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] uppercase text-xs">
                                    {opData.columns.map((col) => (
                                        <th key={col} className="py-3 pr-4">
                                            {col}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {opData.rows.slice(0, 60).map((row, idx) => (
                                    <tr key={idx} className="border-b border-[var(--color-border)]/50">
                                        {opData.columns.map((col) => (
                                            <td key={col} className="py-3 pr-4">
                                                {String(row[col] ?? '-')}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
        </div>
    );
}
