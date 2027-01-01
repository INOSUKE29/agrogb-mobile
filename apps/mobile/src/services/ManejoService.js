import { executeQuery, atualizarEstoque, inserirAlerta } from '../database/database';
import { SyncWorker } from './SyncWorker';
import { NotificationService } from './notificationService';
import { getSupabase } from './supabase';
import { v4 as uuidv4 } from 'uuid';

const normalizeProductKey = (value) =>
    String(value || '')
        .trim()
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

const formatDateBR = (isoDate) => {
    const clean = String(isoDate || '').slice(0, 10);
    const parts = clean.split('-');
    if (parts.length !== 3) return clean;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

/**
 * Compara uma aplicação com as recomendações ativas para saber se está dentro ou fora do plano.
 * Função pura para facilitar testes unitários.
 */
export function checkApplicationAgainstPlans(produtoNome, talhaoUuid, recommendations = []) {
    const targetKey = normalizeProductKey(produtoNome);
    const activeRecs = (Array.isArray(recommendations) ? recommendations : []).filter((rec) => {
        const st = String(rec?.status || '').toUpperCase();
        return st === 'PENDING' || st === 'APPLIED' || st === 'APPROVED';
    });

    // Prioriza recomendações do mesmo talhão
    const prioritized = [
        ...activeRecs.filter((r) => talhaoUuid && (r.field_uuid === talhaoUuid || r.field_id === talhaoUuid)),
        ...activeRecs.filter((r) => !(talhaoUuid && (r.field_uuid === talhaoUuid || r.field_id === talhaoUuid))),
    ];

    for (const rec of prioritized) {
        let items = rec?.recipe_data;
        if (typeof items === 'string') {
            try {
                items = JSON.parse(items);
            } catch {
                items = [];
            }
        }
        if (!Array.isArray(items)) continue;
        const found = items.some((item) => {
            const name = normalizeProductKey(item?.product || item?.name || item?.produto || '');
            return Boolean(name && targetKey && (name === targetKey || name.includes(targetKey) || targetKey.includes(name)));
        });
        if (found) {
            return {
                matched: true,
                foraDoPlano: false,
                recommendationUuid: rec.uuid || rec.id || null,
                agronomistId: rec.agronomist_id || null,
            };
        }
    }

    const fallbackAgronomist = prioritized.find((r) => r?.agronomist_id)?.agronomist_id || null;
    return {
        matched: false,
        foraDoPlano: true,
        recommendationUuid: null,
        agronomistId: fallbackAgronomist,
    };
}

export const ManejoService = {
    checkApplicationAgainstPlans,

    /**
     * Registra uma aplicação no caderno de campo, checa contra o plano da recomendação (flag fora-do-plano),
     * avisa o agrônomo, dá baixa no estoque e calcula o custo financeiro.
     * @param {Object} dados Objeto contendo os dados do manejo.
     * @returns {Object} { success: boolean, uuid?: string, dataLibStr?: string, foraDoPlano?: boolean, notifiedAgronomist?: boolean, error?: string }
     */
    registrarManejo: async (dados) => {
        try {
            const now = new Date();
            const nowIso = now.toISOString();
            const dataStr = dados.data || nowIso.split('T')[0];

            // Calcular data de liberação
            const carencia = parseInt(dados.carencia_dias, 10) || 0;
            const dataLib = new Date(`${dataStr}T12:00:00Z`); // Evitar timezone bug
            dataLib.setDate(dataLib.getDate() + carencia);
            const dataLibStr = dataLib.toISOString().split('T')[0];

            const produtoUpper = String(dados.produto_nome || '').trim().toUpperCase();
            const pragaBase = String(dados.praga_alvo || '').trim().toUpperCase();
            const area = parseFloat(dados.area_hectares) || 1;
            const dose = parseFloat(dados.dose_ha) || 0;
            const preco = parseFloat(dados.preco_unitario) || 0;
            const custoTotal = dose * area * preco;
            const culturaUpper = String(dados.cultura || '').trim().toUpperCase();

            // Resolve nome legível do talhão para o histórico e aviso ao agrônomo
            let talhaoNome = String(dados.talhao_nome || '').trim().toUpperCase();
            if (!talhaoNome && dados.talhao_uuid) {
                try {
                    const resF = await executeQuery('SELECT nome FROM fields WHERE uuid = ? LIMIT 1', [dados.talhao_uuid]);
                    if (resF?.rows?.length > 0) talhaoNome = String(resF.rows.item(0).nome || '').toUpperCase();
                } catch {
                    // Ignora
                }
                if (!talhaoNome) {
                    try {
                        const resT = await executeQuery('SELECT nome FROM talhoes WHERE uuid = ? LIMIT 1', [dados.talhao_uuid]);
                        if (resT?.rows?.length > 0) talhaoNome = String(resT.rows.item(0).nome || '').toUpperCase();
                    } catch {
                        // Ignora
                    }
                }
            }

            // P0-3b: Checa contra o plano da recomendação (ou respeita vínculo explícito quando veio de "Marcar como aplicada")
            let foraDoPlano = false;
            let recommendationUuid = dados.recommendation_uuid || null;
            let agronomistId = dados.agronomist_id || null;

            if (recommendationUuid) {
                foraDoPlano = Boolean(dados.fora_do_plano);
            } else {
                try {
                    const recRes = await executeQuery(
                        `SELECT uuid, agronomist_id, field_uuid, recipe_data, status
                         FROM recommendations
                         WHERE (is_deleted = 0 OR is_deleted IS NULL)
                           AND status IN ('PENDING', 'APPLIED', 'APPROVED')`
                    );
                    const recs = [];
                    for (let i = 0; i < (recRes?.rows?.length || 0); i++) {
                        recs.push(recRes.rows.item(i));
                    }
                    const check = checkApplicationAgainstPlans(produtoUpper, dados.talhao_uuid, recs);
                    foraDoPlano = check.foraDoPlano;
                    recommendationUuid = check.recommendationUuid;
                    if (!agronomistId) agronomistId = check.agronomistId;
                } catch {
                    // Se não houver tabela/recomendações, registra como fora do plano sem bloquear o produtor
                    foraDoPlano = true;
                }
            }

            // Se ainda não temos agrônomo identificado, busca o vínculo ativo mais recente
            if (!agronomistId) {
                try {
                    const linkRes = await executeQuery(
                        `SELECT agronomist_id FROM agronomist_client_links WHERE status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1`
                    );
                    if (linkRes?.rows?.length > 0) {
                        agronomistId = linkRes.rows.item(0).agronomist_id || null;
                    }
                } catch {
                    // Ignora caso tabela não exista
                }
            }

            const foraFlagInt = foraDoPlano ? 1 : 0;
            const pragaTargetPayload = foraDoPlano && !pragaBase.includes('FORA DO PLANO')
                ? `${pragaBase ? `${pragaBase} • ` : ''}[FORA DO PLANO]`
                : pragaBase;

            const appUuid = uuidv4();
            try {
                await executeQuery(
                    `INSERT INTO aplicacoes (
                        uuid, talhao_uuid, produto_nome, praga_alvo, dose_ha, volume_calda_l, data, carencia_dias, data_liberacao, last_updated,
                        recommendation_uuid, fora_do_plano, notificado_agronomo, agronomist_id, cultura, talhao_nome
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        appUuid,
                        dados.talhao_uuid,
                        produtoUpper,
                        pragaBase,
                        dose,
                        parseFloat(dados.volume_calda_l) || 0,
                        dataStr,
                        carencia,
                        dataLibStr,
                        nowIso,
                        recommendationUuid,
                        foraFlagInt,
                        1,
                        agronomistId,
                        culturaUpper,
                        talhaoNome,
                    ]
                );
            } catch {
                // Fallback seguro para instalações antigas ainda sem as colunas extras
                await executeQuery(
                    'INSERT INTO aplicacoes (uuid, talhao_uuid, produto_nome, praga_alvo, dose_ha, volume_calda_l, data, carencia_dias, data_liberacao, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [appUuid, dados.talhao_uuid, produtoUpper, pragaTargetPayload, dose, parseFloat(dados.volume_calda_l) || 0, dataStr, carencia, dataLibStr, nowIso]
                );
            }

            // TITANIUM QUEUE: Motor Offline-First (Aplicação)
            // Mantém compatibilidade com a coluna `produto` no Supabase live; flag [FORA DO PLANO] segue em praga_alvo.
            SyncWorker.enqueue('aplicacoes', 'INSERT', appUuid, {
                uuid: appUuid,
                talhao_uuid: dados.talhao_uuid,
                produto: produtoUpper,
                produto_nome: produtoUpper,
                praga_alvo: pragaTargetPayload,
                dose_ha: dose,
                volume_calda_l: parseFloat(dados.volume_calda_l) || 0,
                data: dataStr,
                carencia_dias: carencia,
                data_liberacao: dataLibStr,
                last_updated: nowIso,
                is_deleted: 0,
            });

            // P0-3b: Avisar o agrônomo (alerta local + escritor v2_notifications + push) sem nunca bloquear o produtor
            const notifTitle = foraDoPlano
                ? 'Aplicação fora do plano registrada'
                : 'Aplicação confirmada (dentro do plano)';
            const notifMessage =
                `Produto: ${produtoUpper} • Dose: ${dose}/ha • Data: ${formatDateBR(dataStr)} • ` +
                `Talhão: ${talhaoNome || 'Não informado'}${culturaUpper ? ` (${culturaUpper})` : ''}` +
                `${foraDoPlano ? ' • FORA DO PLANO' : ' • Conforme recomendação'}`;

            try {
                await inserirAlerta(
                    foraDoPlano ? 'APLICACAO_FORA_PLANO' : 'APLICACAO_CONFORME_PLANO',
                    notifMessage
                );
            } catch {
                // Não bloqueia o registro principal
            }

            try {
                if (agronomistId) {
                    let currentUserId = dados.user_id || null;
                    if (!currentUserId) {
                        try {
                            const sb = getSupabase();
                            const { data: sessionData } = await sb?.auth?.getSession?.() || {};
                            currentUserId = sessionData?.session?.user?.id || null;
                        } catch {
                            currentUserId = null;
                        }
                    }
                    await NotificationService.createAndSendNotification({
                        recipientId: agronomistId,
                        senderId: currentUserId,
                        title: notifTitle,
                        message: notifMessage,
                        type: foraDoPlano ? 'warning' : 'success',
                        category: foraDoPlano ? 'APLICACAO_FORA_PLANO' : 'APLICACAO_CONFORME_PLANO',
                        referenceId: appUuid,
                        link: 'HistoricoAplicacoes',
                    });
                }
            } catch {
                // Fila opcional caso offline/sem agrônomo vinculado
            }

            // TITANIUM CUSTEIO: Motor Financeiro Automático
            if (custoTotal > 0) {
                const finUuid = uuidv4();
                await executeQuery(
                    `INSERT INTO financeiro_transacoes (uuid, tipo, categoria, descricao, valor, vencimento, status, talhao_uuid, operacao_uuid, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
                    [finUuid, 'PAGAR', 'INSUMOS AGRÍCOLAS', `Custeio: Aplicação de ${produtoUpper}`, custoTotal, dataStr, 'PAGO', dados.talhao_uuid, appUuid, nowIso]
                );

                SyncWorker.enqueue('financeiro_transacoes', 'INSERT', finUuid, {
                    uuid: finUuid,
                    tipo: 'PAGAR',
                    categoria: 'INSUMOS AGRÍCOLAS',
                    descricao: `Custeio: Aplicação de ${produtoUpper}`,
                    valor: custoTotal,
                    vencimento: dataStr,
                    status: 'PAGO',
                    talhao_uuid: dados.talhao_uuid,
                    operacao_uuid: appUuid,
                    last_updated: nowIso,
                    is_deleted: 0,
                });
            }

            // BAIXA DE ESTOQUE (NÃO BLOQUEANTE)
            const qtdBaixa = dose * area;
            if (qtdBaixa > 0) {
                await atualizarEstoque(produtoUpper, -qtdBaixa, dataStr);
            }

            return {
                success: true,
                uuid: appUuid,
                dataLibStr,
                foraDoPlano,
                recommendationUuid,
                agronomistId,
                notifiedAgronomist: true,
            };
        } catch (e) {
            console.log('Erro no ManejoService:', e);
            return { success: false, error: e.message };
        }
    },
};
