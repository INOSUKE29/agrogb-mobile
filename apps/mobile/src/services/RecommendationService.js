import { executeQuery, genericUpsert } from '../database/database';
import { SyncWorker } from './SyncWorker';
import { ManejoService } from './ManejoService';
import { NotificationService } from './notificationService';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

// Fase 1: Contrato unificado de status entre recommendations (mobile) e receitas_adubacao (desktop)
export const mapMobileStatusToDesktop = (status) => {
    const upper = String(status || '').trim().toUpperCase();
    if (upper === 'APPLIED') return 'concluida';
    if (upper === 'CANCELLED') return 'cancelada';
    if (upper === 'DRAFT') return 'rascunho';
    return 'enviada';
};

export const mapDesktopStatusToMobile = (status) => {
    const lower = String(status || '').trim().toLowerCase();
    if (['concluida', 'aprovada', 'applied', 'approved'].includes(lower)) return 'APPLIED';
    if (['cancelada', 'rejeitada', 'cancelled'].includes(lower)) return 'CANCELLED';
    if (['rascunho', 'draft'].includes(lower)) return 'DRAFT';
    return 'PENDING';
};

export const RecommendationService = {
    /**
     * Cria uma nova recomendação técnica offline-first (alinhada ao schema SQLite v2) e enfileira na outbox
     */
    createRecommendation: async (rec) => {
        try {
            const uuid = rec.uuid || uuidv4();
            const now = new Date().toISOString();
            const scheduledDate = rec.scheduled_date || now.split('T')[0];
            const applicationType = rec.application_type || rec.recipe_type || 'GOTEJO';
            const recipeDataString =
                typeof rec.recipe_data === 'string'
                    ? rec.recipe_data
                    : JSON.stringify(rec.recipe_data || []);

            const newRec = {
                uuid,
                agronomist_id: rec.agronomist_id || null,
                client_id: rec.client_id || 'unknown-client',
                farm_uuid: rec.farm_uuid || rec.farm_id || 'default-farm',
                field_uuid: rec.field_uuid || rec.field_id || 'default-field',
                planting_uuid: rec.planting_uuid || rec.planting_id || null,
                title: rec.title || `Recomendação ${applicationType}`,
                description: rec.description ?? rec.notes ?? '',
                application_type: applicationType,
                recipe_data: recipeDataString,
                scheduled_date: scheduledDate,
                status: rec.status || 'PENDING', // DRAFT, PENDING, APPLIED, CANCELLED
                receita_adubacao_id: rec.receita_adubacao_id || null,
                source_platform: 'mobile',
                sync_status: 0,
                is_deleted: 0,
                last_updated: now,
            };

            await genericUpsert('recommendations', newRec);
            await SyncWorker.enqueue('recommendations', 'INSERT', uuid, newRec);

            // Fase 3: notificação e push ao produtor quando recomendação é enviada (não rascunho)
            if (newRec.status !== 'DRAFT' && newRec.client_id && newRec.client_id !== 'unknown-client' && newRec.agronomist_id) {
                try {
                    await NotificationService.sendRecommendationNotification({
                        recipientId: newRec.client_id,
                        senderId: newRec.agronomist_id,
                        title: 'Nova Recomendação Técnica',
                        message: `${newRec.title} (${newRec.application_type})`,
                        referenceId: uuid,
                        link: 'RecommendationsList',
                    });
                } catch {
                    // Nunca bloqueia criação offline da recomendação
                }
            }

            return { success: true, uuid };
        } catch (e) {
            console.log('Erro ao criar recomendação:', e.message || e);
            return { success: false, error: e.message };
        }
    },

    /**
     * Recupera a lista de recomendações ativas baseada na role do usuário
     */
    getRecommendations: async (userUuid, role) => {
        try {
            let sql = `
                SELECT r.*,
                       u.nome_completo as agronomist_name,
                       c.nome_completo as client_name,
                       fi.nome as field_name,
                       p.cultura as planting_culture
                FROM recommendations r
                LEFT JOIN usuarios u ON r.agronomist_id = u.uuid
                LEFT JOIN usuarios c ON r.client_id = c.uuid
                LEFT JOIN fields fi ON r.field_uuid = fi.uuid
                LEFT JOIN plantings p ON r.planting_uuid = p.uuid
                WHERE (r.is_deleted = 0 OR r.is_deleted IS NULL)
            `;
            const params = [];

            if (role === 'AGRONOMO') {
                sql += ' AND r.agronomist_id = ?';
                params.push(userUuid);
            } else if (role === 'CLIENTE' || role === 'AGRICULTOR' || role === 'PRODUTOR') {
                sql += ' AND r.client_id = ?';
                params.push(userUuid);
            }

            sql += ' ORDER BY r.last_updated DESC';

            const res = await executeQuery(sql, params);
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) {
                const item = res.rows.item(i);
                try {
                    item.recipe_data = JSON.parse(item.recipe_data);
                } catch {
                    item.recipe_data = [];
                }
                rows.push(item);
            }
            return rows;
        } catch (e) {
            console.log('Erro ao obter recomendações:', e.message || e);
            return [];
        }
    },

    /**
     * Atualiza o status de execução de uma recomendação técnica (ex: CLIENTE clica em "Aplicar")
     */
    updateRecommendationStatus: async (uuid, status) => {
        try {
            const validStatus = ['DRAFT', 'PENDING', 'APPLIED', 'CANCELLED'];
            if (!validStatus.includes(status)) {
                throw new Error('Status de recomendação inválido.');
            }

            const now = new Date().toISOString();
            await executeQuery(
                `UPDATE recommendations SET status = ?, sync_status = 0, last_updated = ? WHERE uuid = ?`,
                [status, now, uuid]
            );
            await SyncWorker.enqueue('recommendations', 'UPDATE', uuid, {
                uuid,
                status,
                last_updated: now,
            });

            if (status === 'APPLIED' || status === 'CANCELLED') {
                try {
                    const resRec = await executeQuery('SELECT * FROM recommendations WHERE uuid = ?', [uuid]);
                    if (resRec.rows.length > 0) {
                        const rec = resRec.rows.item(0);
                        if (rec?.agronomist_id) {
                            try {
                                await NotificationService.createAndSendNotification({
                                    recipientId: rec.agronomist_id,
                                    senderId: rec.client_id && rec.client_id !== 'unknown-client' ? rec.client_id : null,
                                    title: status === 'APPLIED'
                                        ? 'Recomendação aplicada pelo produtor'
                                        : 'Recomendação recusada pelo produtor',
                                    message: `${rec.title || 'Prescrição técnica'} marcada como ${status === 'APPLIED' ? 'APLICADA' : 'RECUSADA'}.`,
                                    type: status === 'APPLIED' ? 'success' : 'warning',
                                    category: 'RECOMMENDATION_RESPONSE',
                                    referenceId: uuid,
                                    link: 'AgronomistRecommendations',
                                });
                            } catch {
                                // Best-effort
                            }
                        }
                        if (status === 'APPLIED') {
                            let recipeData = [];
                            try {
                                recipeData = typeof rec.recipe_data === 'string' ? JSON.parse(rec.recipe_data) : rec.recipe_data;
                            } catch {
                                recipeData = [];
                            }
                            if (!Array.isArray(recipeData)) recipeData = [];

                            let areaHectares = 1;
                            let fieldName = '';
                            const fieldKey = rec.field_uuid || rec.field_id;
                            if (fieldKey) {
                                try {
                                    const resField = await executeQuery('SELECT nome, area FROM fields WHERE uuid = ? LIMIT 1', [fieldKey]);
                                    if (resField?.rows?.length > 0) {
                                        fieldName = resField.rows.item(0).nome || '';
                                        areaHectares = parseFloat(resField.rows.item(0).area) || 1;
                                    }
                                } catch {
                                    try {
                                        const resT = await executeQuery('SELECT nome, area_ha FROM talhoes WHERE uuid = ? LIMIT 1', [fieldKey]);
                                        if (resT?.rows?.length > 0) {
                                            fieldName = resT.rows.item(0).nome || '';
                                            areaHectares = parseFloat(resT.rows.item(0).area_ha) || 1;
                                        }
                                    } catch {
                                        areaHectares = 1;
                                    }
                                }
                            }

                            for (const item of recipeData) {
                                const produtoNome = item.product || item.name || item.produto || '';
                                const dose = parseFloat(item.dosage) || 0;

                                const manejoObj = {
                                    talhao_uuid: fieldKey,
                                    talhao_nome: fieldName,
                                    cultura: rec.planting_culture || '',
                                    produto_nome: produtoNome,
                                    praga_alvo: `PRESCRIÇÃO ${rec.application_type || 'TECNICA'}`,
                                    dose_ha: dose,
                                    volume_calda_l: 0,
                                    carencia_dias: 7,
                                    area_hectares: areaHectares,
                                    preco_unitario: 0,
                                    data: now.split('T')[0],
                                    recommendation_uuid: rec.uuid || uuid,
                                    agronomist_id: rec.agronomist_id || null,
                                    fora_do_plano: 0,
                                };

                                await ManejoService.registrarManejo(manejoObj);
                            }
                        }
                    }
                } catch (execErr) {
                    console.log('Erro na auto-execução da prescrição:', execErr);
                }
            }

            return { success: true };
        } catch (e) {
            console.log('Erro ao atualizar status da recomendação:', e.message || e);
            return { success: false, error: e.message };
        }
    },
};
