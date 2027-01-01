// monitoramentoFormat.js — Formata registros de v2_monitoramentos para exibição humana (sem JSON cru)

const formatDateShort = (dateStr) => {
    if (!dateStr) return '';
    const clean = String(dateStr).slice(0, 10);
    const parts = clean.split('-');
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}`;
    }
    return clean;
};

const formatPlainKey = (key) =>
    String(key || '')
        .replace(/_/g, ' ')
        .trim()
        .replace(/^\w/, (c) => c.toUpperCase());

/**
 * Normaliza qualquer item de v2_monitoramentos (incluindo espelhos COLHEITA vindos do SyncWorker)
 * para exibição sem chaves JSON (`{`, `"`) na UI.
 */
export function formatMonitoramentoDisplay(item) {
    const rawObs = item?.observacao_usuario ?? '';
    const obsStr = typeof rawObs === 'string' ? rawObs.trim() : '';
    const statusUpper = String(item?.status || '').trim().toUpperCase();
    const isHarvestStatus = statusUpper === 'COLHEITA';

    let parsed = null;
    if (obsStr.startsWith('{') && obsStr.endsWith('}')) {
        try {
            const candidate = JSON.parse(obsStr);
            if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
                parsed = candidate;
            }
        } catch {
            parsed = null;
        }
    }

    const looksLikeHarvest =
        isHarvestStatus ||
        (parsed && (parsed.produto !== undefined || parsed.quantidade !== undefined));

    if (parsed && looksLikeHarvest) {
        const cultura = String(parsed.cultura || item?.cultura_id || 'COLHEITA').trim().toUpperCase();
        const produto = String(parsed.produto || cultura || 'PRODUTO').trim().toUpperCase();
        const qty = Number(parsed.quantidade) || 0;
        const congelado = Number(parsed.congelado) || 0;
        const descarte = Number(parsed.descarte) || 0;
        const dateFmt = formatDateShort(parsed.data || item?.data || item?.criado_em);
        const extraObs = String(parsed.observacao || '').trim();

        const parts = [`Colheita: ${qty} kg de ${produto}`];
        if (dateFmt) parts.push(dateFmt);
        let description = parts.join(' — ');

        const extras = [];
        if (congelado > 0) extras.push(`Congelado: ${congelado} kg`);
        if (descarte > 0) extras.push(`Descarte: ${descarte} kg`);
        if (extraObs) extras.push(extraObs);
        if (extras.length > 0) {
            description += ` • ${extras.join(' • ')}`;
        }

        return {
            isHarvestMirror: true,
            tagLabel: 'COLHEITA',
            tagColor: '#16A34A',
            title: cultura,
            description,
        };
    }

    if (parsed) {
        const summaryParts = [];
        Object.entries(parsed).forEach(([key, value]) => {
            if (value === null || value === undefined || value === '') return;
            summaryParts.push(`${formatPlainKey(key)}: ${String(value)}`);
        });
        return {
            isHarvestMirror: isHarvestStatus,
            tagLabel: isHarvestStatus ? 'COLHEITA' : null,
            tagColor: isHarvestStatus ? '#16A34A' : null,
            title: item?.cultura_id || (isHarvestStatus ? 'COLHEITA' : ''),
            description: summaryParts.join(' • ') || 'Sem observações adicionais.',
        };
    }

    return {
        isHarvestMirror: isHarvestStatus,
        tagLabel: isHarvestStatus ? 'COLHEITA' : null,
        tagColor: isHarvestStatus ? '#16A34A' : null,
        title: item?.cultura_id || (isHarvestStatus ? 'COLHEITA' : ''),
        description: obsStr || '',
    };
}

export default formatMonitoramentoDisplay;
