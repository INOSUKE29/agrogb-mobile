import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { supabase } from './supabase';
import { TABLE_NAMES, isAgronomoRole } from '@agrogb/types';

export type ReportModuleId = 'finance' | 'production' | 'inventory' | 'agronomic';

export interface DREMonthlyPoint {
    month: string;
    receitas: number;
    despesas: number;
    resultado: number;
}

export interface DRECategoryItem {
    categoria: string;
    valor: number;
}

export interface DREEntryRow {
    data: string;
    origem: string;
    tipo: 'RECEITA' | 'DESPESA';
    categoria: string;
    descricao: string;
    valor: number;
}

export interface FinancialDREResult {
    receitaBruta: number;
    custoCompras: number;
    despesasOperacionais: number;
    totalDespesas: number;
    resultadoLiquido: number;
    margemPercentual: number;
    monthlySeries: DREMonthlyPoint[];
    categories: DRECategoryItem[];
    entries: DREEntryRow[];
}

export interface OperationalReportResult {
    title: string;
    columns: string[];
    rows: Record<string, string | number>[];
    totalCount: number;
}

const toNumber = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
};

const extractDate = (row: Record<string, unknown>): string => {
    const raw =
        row.data ||
        row.data_vencimento ||
        row.data_pagamento ||
        row.data_aplicacao ||
        row.created_at ||
        '';
    return String(raw).slice(0, 10);
};

const inDateRange = (dateStr: string, start: string, end: string): boolean => {
    if (!dateStr) return false;
    if (start && dateStr < start) return false;
    if (end && dateStr > end) return false;
    return true;
};

const formatBRL = (val: number): string =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function safeSelect(
    tableName?: string,
    ownerFilter?: { column: 'user_id' | 'usuario_id'; value: string } | null
): Promise<Record<string, unknown>[]> {
    if (!tableName || !String(tableName).trim()) {
        return [];
    }
    let query = supabase.from(tableName).select('*').limit(1000);
    if (ownerFilter?.value) {
        query = query.eq(ownerFilter.column, ownerFilter.value);
    }
    const { data, error } = await query;
    if (error || !data) {
        return [];
    }
    return (data as Record<string, unknown>[]).filter(
        (r) => r.is_deleted !== true && r.is_deleted !== 1
    );
}

export const FinancialReportsService = {
    async fetchFinancialDRE(
        startDate: string,
        endDate: string,
        role?: string | null
    ): Promise<FinancialDREResult> {
        if (isAgronomoRole(role)) {
            throw new Error('Acesso restrito: perfil Agrônomo não tem permissão para relatórios financeiros.');
        }

        const [vendas, compras, custos, transacoes] = await Promise.all([
            safeSelect(TABLE_NAMES.VENDAS),
            safeSelect(TABLE_NAMES.COMPRAS),
            safeSelect(TABLE_NAMES.CUSTOS),
            safeSelect(TABLE_NAMES.FINANCEIRO_TRANSACOES),
        ]);

        const entries: DREEntryRow[] = [];
        let receitaBruta = 0;
        let custoCompras = 0;
        let despesasOperacionais = 0;

        for (const v of vendas) {
            const dt = extractDate(v);
            if (!inDateRange(dt, startDate, endDate)) continue;
            const valor = toNumber(v.valor_total ?? v.valor ?? 0);
            if (valor <= 0) continue;
            receitaBruta += valor;
            entries.push({
                data: dt,
                origem: 'Vendas',
                tipo: 'RECEITA',
                categoria: 'Venda de Produção',
                descricao: String(v.produto || v.cliente_nome || 'Venda registrada'),
                valor,
            });
        }

        for (const c of compras) {
            const dt = extractDate(c);
            if (!inDateRange(dt, startDate, endDate)) continue;
            const valor = toNumber(c.valor_total ?? c.valor ?? 0);
            if (valor <= 0) continue;
            custoCompras += valor;
            entries.push({
                data: dt,
                origem: 'Compras',
                tipo: 'DESPESA',
                categoria: String(c.categoria || 'Insumos e Compras'),
                descricao: String(c.item || c.produto || c.fornecedor || 'Compra de insumo'),
                valor,
            });
        }

        for (const k of custos) {
            const dt = extractDate(k);
            if (!inDateRange(dt, startDate, endDate)) continue;
            const valor = toNumber(k.valor_total ?? k.valor ?? 0);
            if (valor <= 0) continue;
            despesasOperacionais += valor;
            entries.push({
                data: dt,
                origem: 'Custos',
                tipo: 'DESPESA',
                categoria: String(k.categoria || k.tipo || 'Custo Operacional'),
                descricao: String(k.descricao || k.produto || 'Custo de campo'),
                valor,
            });
        }

        for (const t of transacoes) {
            const dt = extractDate(t);
            if (!inDateRange(dt, startDate, endDate)) continue;
            const valor = toNumber(t.valor ?? t.amount ?? 0);
            if (valor <= 0) continue;
            const tipoRaw = String(t.tipo || t.type || '').toUpperCase();
            const isReceita = tipoRaw === 'RECEITA' || tipoRaw === 'ENTRADA' || tipoRaw === 'INCOME';
            if (isReceita) {
                receitaBruta += valor;
            } else {
                despesasOperacionais += valor;
            }
            entries.push({
                data: dt,
                origem: 'Financeiro V2',
                tipo: isReceita ? 'RECEITA' : 'DESPESA',
                categoria: String(t.categoria || (isReceita ? 'Receita Financeira' : 'Despesa Financeira')),
                descricao: String(t.descricao || 'Lançamento financeiro'),
                valor,
            });
        }

        entries.sort((a, b) => (a.data < b.data ? 1 : -1));

        const totalDespesas = custoCompras + despesasOperacionais;
        const resultadoLiquido = receitaBruta - totalDespesas;
        const margemPercentual =
            receitaBruta > 0 ? Math.round((resultadoLiquido / receitaBruta) * 1000) / 10 : 0;

        // Série mensal para gráfico
        const monthMap = new Map<string, { receitas: number; despesas: number }>();
        for (const entry of entries) {
            const monthKey = entry.data.slice(0, 7) || 'N/A';
            const prev = monthMap.get(monthKey) || { receitas: 0, despesas: 0 };
            if (entry.tipo === 'RECEITA') prev.receitas += entry.valor;
            else prev.despesas += entry.valor;
            monthMap.set(monthKey, prev);
        }

        const monthlySeries: DREMonthlyPoint[] = Array.from(monthMap.entries())
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([month, totals]) => ({
                month,
                receitas: Math.round(totals.receitas * 100) / 100,
                despesas: Math.round(totals.despesas * 100) / 100,
                resultado: Math.round((totals.receitas - totals.despesas) * 100) / 100,
            }));

        // Despesas por categoria
        const catMap = new Map<string, number>();
        for (const entry of entries) {
            if (entry.tipo !== 'DESPESA') continue;
            catMap.set(entry.categoria, (catMap.get(entry.categoria) || 0) + entry.valor);
        }
        const categories: DRECategoryItem[] = Array.from(catMap.entries())
            .map(([categoria, valor]) => ({ categoria, valor: Math.round(valor * 100) / 100 }))
            .sort((a, b) => b.valor - a.valor)
            .slice(0, 8);

        return {
            receitaBruta,
            custoCompras,
            despesasOperacionais,
            totalDespesas,
            resultadoLiquido,
            margemPercentual,
            monthlySeries,
            categories,
            entries,
        };
    },

    async fetchOperationalReport(
        reportType: Exclude<ReportModuleId, 'finance'>,
        startDate: string,
        endDate: string,
        targetUserId?: string | null
    ): Promise<OperationalReportResult> {
        const userFilter = targetUserId ? { column: 'user_id' as const, value: targetUserId } : null;
        const usuarioFilter = targetUserId ? { column: 'usuario_id' as const, value: targetUserId } : null;
        if (reportType === 'production') {
            const [colheitasA, colheitasB, plantios] = await Promise.all([
                safeSelect((TABLE_NAMES as Record<string, string>).COLHEITAS || 'colheitas', userFilter),
                safeSelect('v2_colheitas', userFilter),
                safeSelect('v2_plantios', userFilter),
            ]);
            const colheitas = colheitasA.length > 0 ? colheitasA : colheitasB.length > 0 ? colheitasB : plantios;
            const filtered = colheitas.filter((r) => inDateRange(extractDate(r), startDate, endDate));
            return {
                title: 'Produtividade por Talhão (Colheitas)',
                columns: ['Data', 'Cultura', 'Talhão', 'Quantidade', 'Unidade'],
                rows: filtered.map((r) => ({
                    Data: extractDate(r),
                    Cultura: String(r.cultura || r.cultura_nome || r.produto || '-'),
                    Talhão: String(r.talhao || r.talhao_nome || r.area || '-'),
                    Quantidade: toNumber(r.quantidade ?? r.peso_kg ?? r.quantidade_pes ?? 0),
                    Unidade: String(r.unidade || 'KG'),
                })),
                totalCount: filtered.length,
            };
        }

        if (reportType === 'inventory') {
            const [estoqueV2, produtos] = await Promise.all([
                safeSelect((TABLE_NAMES as Record<string, string>).ESTOQUE || 'v2_estoque_atual', usuarioFilter),
                safeSelect('v2_produtos'),
            ]);
            const prodMap = new Map<string, Record<string, unknown>>();
            for (const p of produtos) {
                const key = String(p.uuid || p.id || '');
                if (key) prodMap.set(key, p);
            }
            return {
                title: 'Inventário de Insumos e Estoque',
                columns: ['Produto', 'Categoria', 'Saldo Atual', 'Unidade', 'Atualizado em'],
                rows: estoqueV2.map((r) => {
                    const prod = prodMap.get(String(r.produto_uuid || r.produto_id || '')) || {};
                    return {
                        Produto: String(prod.nome || r.produto || r.nome || 'Produto'),
                        Categoria: String(prod.categoria || r.categoria || 'Insumo'),
                        'Saldo Atual': toNumber(r.quantidade ?? r.saldo ?? 0),
                        Unidade: String(prod.unidade_medida || prod.unidade || r.unidade || 'UN'),
                        'Atualizado em': extractDate(r) || '-',
                    };
                }),
                totalCount: estoqueV2.length,
            };
        }

        const aplicacoes = await safeSelect((TABLE_NAMES as Record<string, string>).APLICACOES || 'aplicacoes', userFilter);
        const filtered = aplicacoes.filter((r) => inDateRange(extractDate(r), startDate, endDate));
        return {
            title: 'Caderno Agrícola (Aplicações e Manejos)',
            columns: ['Data', 'Produto', 'Dose', 'Unidade', 'Operador'],
            rows: filtered.map((r) => ({
                Data: extractDate(r),
                Produto: String(r.produto || r.insumo || '-'),
                Dose: toNumber(r.dose ?? r.quantidade ?? 0),
                Unidade: String(r.unidade || 'L/ha'),
                Operador: String(r.operador || r.responsavel || '-'),
            })),
            totalCount: filtered.length,
        };
    },

    exportDREToPDF(dre: FinancialDREResult, startDate: string, endDate: string): void {
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.text('AgroGB — Relatório Financeiro V2 (DRE)', 14, 20);
        doc.setFontSize(10);
        doc.text(`Período: ${startDate} a ${endDate}`, 14, 28);
        doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 14, 34);

        doc.setFontSize(12);
        doc.text('Resumo DRE', 14, 46);
        doc.setFontSize(10);
        doc.text(`Receita Bruta: ${formatBRL(dre.receitaBruta)}`, 14, 54);
        doc.text(`Custo de Compras / Insumos: ${formatBRL(dre.custoCompras)}`, 14, 61);
        doc.text(`Despesas Operacionais: ${formatBRL(dre.despesasOperacionais)}`, 14, 68);
        doc.text(`Total de Despesas: ${formatBRL(dre.totalDespesas)}`, 14, 75);
        doc.text(`Resultado Líquido: ${formatBRL(dre.resultadoLiquido)} (Margem: ${dre.margemPercentual}%)`, 14, 82);

        doc.setFontSize(12);
        doc.text(`Lançamentos (${dre.entries.length})`, 14, 96);
        doc.setFontSize(9);

        let y = 104;
        for (const entry of dre.entries.slice(0, 45)) {
            if (y > 280) {
                doc.addPage();
                y = 20;
            }
            const line = `${entry.data} | ${entry.tipo} | ${entry.origem} | ${entry.categoria.slice(0, 20)} | ${formatBRL(entry.valor)}`;
            doc.text(line, 14, y);
            y += 6;
        }

        doc.save(`AgroGB_DRE_${startDate}_${endDate}.pdf`);
    },

    exportDREToExcel(dre: FinancialDREResult, startDate: string, endDate: string): void {
        const wb = XLSX.utils.book_new();
        const resumoSheet = XLSX.utils.json_to_sheet([
            { Indicador: 'Receita Bruta', Valor: dre.receitaBruta },
            { Indicador: 'Custo de Compras / Insumos', Valor: dre.custoCompras },
            { Indicador: 'Despesas Operacionais', Valor: dre.despesasOperacionais },
            { Indicador: 'Total de Despesas', Valor: dre.totalDespesas },
            { Indicador: 'Resultado Líquido (DRE)', Valor: dre.resultadoLiquido },
            { Indicador: 'Margem Líquida (%)', Valor: dre.margemPercentual },
        ]);
        const entriesSheet = XLSX.utils.json_to_sheet(
            dre.entries.map((e) => ({
                Data: e.data,
                Origem: e.origem,
                Tipo: e.tipo,
                Categoria: e.categoria,
                Descrição: e.descricao,
                Valor: e.valor,
            }))
        );
        XLSX.utils.book_append_sheet(wb, resumoSheet, 'Resumo_DRE');
        XLSX.utils.book_append_sheet(wb, entriesSheet, 'Lancamentos');
        XLSX.writeFile(wb, `AgroGB_DRE_${startDate}_${endDate}.xlsx`);
    },

    exportOperationalToPDF(report: OperationalReportResult, startDate: string, endDate: string): void {
        const doc = new jsPDF();
        doc.setFontSize(16);
        doc.text(`AgroGB — ${report.title}`, 14, 20);
        doc.setFontSize(10);
        doc.text(`Período: ${startDate} a ${endDate} • Total de registros: ${report.totalCount}`, 14, 28);

        let y = 40;
        doc.setFontSize(9);
        for (const row of report.rows.slice(0, 50)) {
            if (y > 280) {
                doc.addPage();
                y = 20;
            }
            const line = report.columns.map((c) => `${c}: ${row[c] ?? '-'}`).join(' | ');
            doc.text(line.slice(0, 110), 14, y);
            y += 6;
        }
        doc.save(`AgroGB_${report.title.replace(/\s+/g, '_')}_${startDate}_${endDate}.pdf`);
    },

    exportOperationalToExcel(report: OperationalReportResult, startDate: string, endDate: string): void {
        const wb = XLSX.utils.book_new();
        const sheet = XLSX.utils.json_to_sheet(report.rows);
        XLSX.utils.book_append_sheet(wb, sheet, 'Dados');
        XLSX.writeFile(wb, `AgroGB_${report.title.replace(/\s+/g, '_')}_${startDate}_${endDate}.xlsx`);
    },
};
