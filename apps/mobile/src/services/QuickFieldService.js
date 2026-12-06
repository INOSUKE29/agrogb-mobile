import { v4 as uuidv4 } from 'uuid';
import {
    enqueueOutboxInTx,
    executeTransaction,
    getColheitasRecentes,
    insertColheita,
} from '../database/database';
import { SyncWorker } from './SyncWorker';
import SyncService from './SyncService';
import { DOMAIN_EVENTS, DomainEventBus } from './DomainEventBus';

export const QUICK_MONITORAMENTO_TAGS = [
    { id: 'PRAGA', label: 'Praga' },
    { id: 'DOENCA', label: 'Doença' },
    { id: 'NUTRICAO', label: 'Nutrição' },
    { id: 'IRRIGACAO', label: 'Irrigação/Solo' },
    { id: 'VISTORIA_OK', label: 'Vistoria OK' },
];

export function parseFieldNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    const normalized = String(raw).trim().replace(',', '.');
    if (!normalized) return NaN;
    return Number(normalized);
}

export function validateQuickColheitaField(field, value) {
    if (field === 'cultura') {
        if (!String(value || '').trim()) {
            return 'Informe a cultura (ex.: MORANGO, MILHO).';
        }
        return '';
    }
    if (field === 'produto') {
        if (!String(value || '').trim()) {
            return 'Informe o produto colhido.';
        }
        return '';
    }
    if (field === 'quantidade') {
        const num = parseFieldNumber(value);
        if (!Number.isFinite(num) || num <= 0) {
            return 'Informe uma quantidade maior que zero.';
        }
        return '';
    }
    return '';
}

export async function getQuickColheitaSuggestions(limit = 6) {
    try {
        const recentes = await getColheitasRecentes();
        const seen = new Set();
        const suggestions = [];
        for (const row of recentes || []) {
            const cultura = String(row?.cultura || '').trim().toUpperCase();
            const produto = String(row?.produto || '').trim().toUpperCase();
            if (!cultura || !produto) continue;
            const key = `${cultura}::${produto}`;
            if (seen.has(key)) continue;
            seen.add(key);
            suggestions.push({ cultura, produto });
            if (suggestions.length >= limit) break;
        }
        return suggestions;
    } catch (_) {
        return [];
    }
}

export async function saveQuickColheita({ cultura, produto, quantidade, observacao = '' }) {
    const cleanCultura = String(cultura || '').trim().toUpperCase();
    const cleanProduto = String(produto || '').trim().toUpperCase();
    const cleanObs = String(observacao || '').trim().toUpperCase();
    const parsedQty = parseFieldNumber(quantidade);

    const errors = {
        cultura: validateQuickColheitaField('cultura', cleanCultura),
        produto: validateQuickColheitaField('produto', cleanProduto),
        quantidade: validateQuickColheitaField('quantidade', quantidade),
    };

    if (errors.cultura || errors.produto || errors.quantidade) {
        return { ok: false, errors };
    }

    const uuid = uuidv4();
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    const record = {
        uuid,
        cultura: cleanCultura,
        produto: cleanProduto,
        quantidade: parsedQty,
        congelado: 0,
        data: todayDate,
        observacao: cleanObs,
        last_updated: nowIso,
    };

    await insertColheita(record);

    await SyncWorker.enqueue('colheitas', 'INSERT', uuid, {
        ...record,
        is_deleted: 0,
    });

    await SyncService.refreshOutboxCount().catch(() => {});

    DomainEventBus.emit(DOMAIN_EVENTS.FIELD_OPERATION_RECORDED, {
        type: 'COLHEITA',
        ...record,
    });

    return { ok: true, record };
}

export function validateQuickMonitoramentoField(field, value) {
    if (field === 'observacao') {
        if (!String(value || '').trim()) {
            return 'Descreva a observação ou ocorrência no talhão.';
        }
        return '';
    }
    return '';
}

export async function saveQuickMonitoramento({
    areaId,
    tag = 'VISTORIA_OK',
    observacao = '',
    status = 'CONFIRMADO',
    usuarioId = '',
}) {
    const cleanObs = String(observacao || '').trim();
    const obsError = validateQuickMonitoramentoField('observacao', cleanObs);
    if (!areaId) {
        return { ok: false, errors: { areaId: 'Talhão inválido para monitoramento.' } };
    }
    if (obsError) {
        return { ok: false, errors: { observacao: obsError } };
    }

    const tagObj = QUICK_MONITORAMENTO_TAGS.find((t) => t.id === tag);
    const formattedObs = tagObj ? `[${tagObj.label.toUpperCase()}] ${cleanObs}` : cleanObs;
    const uuid = uuidv4();
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    const record = {
        uuid,
        usuario_id: usuarioId || '',
        area_id: areaId,
        cultura_id: '',
        data: todayDate,
        observacao_usuario: formattedObs,
        status: status === 'RASCUNHO' ? 'RASCUNHO' : 'CONFIRMADO',
        nivel_confianca: 'TÉCNICO',
        geoloc: '',
        criado_em: nowIso,
        last_updated: nowIso,
    };

    await executeTransaction((tx) => {
        tx.executeSql(
            `INSERT INTO v2_monitoramentos
                (uuid, usuario_id, area_id, cultura_id, data, observacao_usuario, status, nivel_confianca, geoloc, criado_em, sync_status, last_updated)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [
                record.uuid,
                record.usuario_id,
                record.area_id,
                record.cultura_id,
                record.data,
                record.observacao_usuario,
                record.status,
                record.nivel_confianca,
                record.geoloc,
                record.criado_em,
                record.last_updated,
            ]
        );
        enqueueOutboxInTx(tx, 'v2_monitoramentos', uuid, 'INSERT', record, nowIso);
    });

    await SyncService.refreshOutboxCount().catch(() => {});

    DomainEventBus.emit(DOMAIN_EVENTS.FIELD_OPERATION_RECORDED, {
        type: 'MONITORAMENTO',
        ...record,
    });

    return { ok: true, record };
}
