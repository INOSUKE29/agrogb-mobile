import { executeQuery } from '../database/database';

export const TIMELINE_EVENT_TYPES = Object.freeze({
    PLANTIO: 'PLANTIO',
    MONITORAMENTO: 'MONITORAMENTO',
    COLHEITA: 'COLHEITA',
    ALERTA: 'ALERTA',
});

function toSortableTimestamp(rawDate) {
    if (!rawDate) return 0;
    const parsed = Date.parse(String(rawDate));
    return Number.isFinite(parsed) ? parsed : 0;
}

export function formatTimelineDate(rawDate) {
    if (!rawDate) return 'Data não informada';
    const str = String(rawDate).trim();
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
    }
    return str.slice(0, 10);
}

/**
 * Agrega eventos operacionais existentes no SQLite local para um talhão/área
 * em ordem cronológica decrescente (mais recente primeiro), 100% offline.
 */
export async function getFieldTimeline({ fieldUuid, fieldName = '' }) {
    if (!fieldUuid) return [];

    const events = [];
    const cropNames = new Set();
    const normalizedFieldName = String(fieldName || '').trim().toUpperCase();

    // 1. Plantios vinculados ao talhão
    try {
        const res = await executeQuery(
            `SELECT uuid, crop_name, variety_name, planting_date, expected_yield, status, last_updated
             FROM plantings
             WHERE field_uuid = ? AND (is_deleted IS NULL OR is_deleted = 0)
             ORDER BY planting_date DESC LIMIT 50`,
            [fieldUuid],
            { skipAudit: true }
        );
        for (let i = 0; i < (res?.rows?.length || 0); i++) {
            const row = res.rows.item(i);
            const crop = String(row.crop_name || '').trim().toUpperCase();
            if (crop) cropNames.add(crop);
            events.push({
                id: `plantio-${row.uuid}`,
                type: TIMELINE_EVENT_TYPES.PLANTIO,
                title: `Plantio • ${row.crop_name || 'Cultura'}`,
                subtitle: row.variety_name ? `Variedade: ${row.variety_name}` : 'Plantio registrado no talhão',
                date: row.planting_date || row.last_updated || '',
                quantity: Number(row.expected_yield) > 0 ? Number(row.expected_yield) : null,
                unit: Number(row.expected_yield) > 0 ? 'kg prev.' : null,
                statusLabel: row.status || 'ATIVO',
            });
        }
    } catch (_) {
        // Tabela plantings ausente ou sem dados
    }

    // 2. Monitoramentos vinculados ao talhão (area_id)
    try {
        const res = await executeQuery(
            `SELECT uuid, data, observacao_usuario, status, nivel_confianca, criado_em
             FROM v2_monitoramentos
             WHERE area_id = ?
             ORDER BY data DESC LIMIT 50`,
            [fieldUuid],
            { skipAudit: true }
        );
        for (let i = 0; i < (res?.rows?.length || 0); i++) {
            const row = res.rows.item(i);
            events.push({
                id: `mon-${row.uuid}`,
                type: TIMELINE_EVENT_TYPES.MONITORAMENTO,
                title: 'Monitoramento de Campo',
                subtitle: row.observacao_usuario || 'Inspeção registrada no talhão',
                date: row.data || row.criado_em || '',
                quantity: null,
                unit: null,
                statusLabel: row.status || row.nivel_confianca || null,
            });
        }
    } catch (_) {
        // Tabela v2_monitoramentos ausente ou sem dados
    }

    // 3. Colheitas associadas às culturas do talhão ou citando o talhão na observação
    try {
        const res = await executeQuery(
            `SELECT uuid, cultura, produto, quantidade, data, observacao
             FROM colheitas
             WHERE is_deleted IS NULL OR is_deleted = 0
             ORDER BY data DESC, id DESC LIMIT 100`,
            [],
            { skipAudit: true }
        );
        for (let i = 0; i < (res?.rows?.length || 0); i++) {
            const row = res.rows.item(i);
            const culturaUpper = String(row.cultura || '').trim().toUpperCase();
            const obsUpper = String(row.observacao || '').trim().toUpperCase();
            const matchesCrop = cropNames.size > 0 && cropNames.has(culturaUpper);
            const matchesName = normalizedFieldName.length >= 2 && obsUpper.includes(normalizedFieldName);

            if (matchesCrop || matchesName) {
                events.push({
                    id: `colheita-${row.uuid}`,
                    type: TIMELINE_EVENT_TYPES.COLHEITA,
                    title: `Colheita • ${row.produto || row.cultura || 'Safra'}`,
                    subtitle: row.observacao || `Cultura: ${row.cultura || 'Não informada'}`,
                    date: row.data || '',
                    quantity: Number(row.quantidade) > 0 ? Number(row.quantidade) : null,
                    unit: Number(row.quantidade) > 0 ? 'kg' : null,
                    statusLabel: 'COLHIDO',
                });
            }
        }
    } catch (_) {
        // Tabela colheitas ausente ou sem dados
    }

    // 4. Alertas mencionando o talhão
    if (normalizedFieldName.length >= 2) {
        try {
            const res = await executeQuery(
                `SELECT uuid, tipo, mensagem, status, data_criacao
                 FROM alertas_pendencias
                 WHERE is_deleted IS NULL OR is_deleted = 0
                 ORDER BY data_criacao DESC LIMIT 50`,
                [],
                { skipAudit: true }
            );
            for (let i = 0; i < (res?.rows?.length || 0); i++) {
                const row = res.rows.item(i);
                const msgUpper = String(row.mensagem || '').toUpperCase();
                if (msgUpper.includes(normalizedFieldName)) {
                    events.push({
                        id: `alerta-${row.uuid}`,
                        type: TIMELINE_EVENT_TYPES.ALERTA,
                        title: `Alerta • ${row.tipo || 'Campo'}`,
                        subtitle: row.mensagem || '',
                        date: row.data_criacao || '',
                        quantity: null,
                        unit: null,
                        statusLabel: row.status || null,
                    });
                }
            }
        } catch (_) {
            // Tabela alertas_pendencias ausente
        }
    }

    events.sort((a, b) => toSortableTimestamp(b.date) - toSortableTimestamp(a.date));
    return events;
}
