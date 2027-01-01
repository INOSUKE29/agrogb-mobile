import { executeQuery } from '../database/database';
import { SyncWorker } from './SyncWorker';
import { supabase } from './supabaseClient';
import { NotificationService } from './notificationService';
import { v4 as uuidv4 } from 'uuid';

/**
 * TechnicalVisitService — Fatia 3 (Piloto Agrônomo Offline-First)
 * Persiste visitas técnicas no SQLite local e enfileira na sync_outbox.
 */
export const TechnicalVisitService = {
    async listVisits(agronomistId = null) {
        const merged = [];
        const seen = new Set();
        try {
            const sql = agronomistId
                ? 'SELECT * FROM technical_visits WHERE is_deleted = 0 AND (agronomist_id = ? OR agronomist_id IS NULL) ORDER BY visit_date ASC, visit_time ASC'
                : 'SELECT * FROM technical_visits WHERE is_deleted = 0 ORDER BY visit_date ASC, visit_time ASC';
            const params = agronomistId ? [agronomistId] : [];
            const res = await executeQuery(sql, params);
            for (let i = 0; i < (res?.rows?.length || 0); i++) {
                const row = res.rows.item(i);
                const key = String(row.uuid || row.id || i);
                seen.add(key);
                merged.push(row);
            }
        } catch (err) {
            console.error('[TechnicalVisitService] Erro ao listar visitas locais:', err?.message || err);
        }

        // Mescla visitas criadas no Desktop (technical_visits no Supabase)
        if (supabase && agronomistId) {
            try {
                const { data, error } = await supabase
                    .from('technical_visits')
                    .select('id, uuid, agronomist_id, client_id, client_name, farm_name, visit_date, visit_time, reason, notes, status')
                    .eq('agronomist_id', agronomistId)
                    .order('visit_date', { ascending: true });
                if (!error && Array.isArray(data)) {
                    data.forEach((remote) => {
                        const key = String(remote.uuid || remote.id);
                        if (seen.has(key)) return;
                        seen.add(key);
                        merged.push({
                            uuid: key,
                            agronomist_id: remote.agronomist_id,
                            client_id: remote.client_id,
                            client_name: remote.client_name || 'Produtor',
                            farm_name: remote.farm_name || 'Propriedade',
                            visit_date: remote.visit_date || '',
                            visit_time: remote.visit_time || '',
                            notes: remote.notes || remote.reason || '',
                            status: String(remote.status || 'PENDENTE').toUpperCase(),
                        });
                    });
                }
            } catch {
                // Offline — mantém somente SQLite local
            }
        }
        return merged;
    },

    async scheduleVisit({
        agronomist_id = null,
        client_id = null,
        client_name = 'Produtor',
        farm_name = 'Propriedade',
        visit_date,
        visit_time = '',
        notes = '',
    }) {
        if (!visit_date || !String(visit_date).trim()) {
            throw new Error('Data da visita é obrigatória.');
        }

        const uuid = uuidv4();
        const now = new Date().toISOString();
        const payload = {
            uuid,
            agronomist_id: agronomist_id || null,
            client_id: client_id || null,
            client_name: String(client_name || 'Produtor').trim(),
            farm_name: String(farm_name || 'Propriedade').trim(),
            visit_date: String(visit_date).trim(),
            visit_time: String(visit_time || '').trim(),
            notes: String(notes || '').trim(),
            status: 'PENDENTE',
            is_deleted: 0,
            last_updated: now,
        };

        await executeQuery(
            `INSERT INTO technical_visits (
                uuid, agronomist_id, client_id, client_name, farm_name,
                visit_date, visit_time, notes, status, sync_status, is_deleted, last_updated
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
            [
                payload.uuid,
                payload.agronomist_id,
                payload.client_id,
                payload.client_name,
                payload.farm_name,
                payload.visit_date,
                payload.visit_time,
                payload.notes,
                payload.status,
                payload.last_updated,
            ]
        );

        await SyncWorker.enqueue('technical_visits', 'INSERT', uuid, payload);

        if (payload.client_id && payload.agronomist_id) {
            try {
                await NotificationService.createAndSendNotification({
                    recipientId: payload.client_id,
                    senderId: payload.agronomist_id,
                    title: 'Visita técnica agendada',
                    message: `Visita marcada para ${payload.visit_date}${payload.visit_time ? ` às ${payload.visit_time}` : ''}${payload.notes ? ` — ${payload.notes}` : ''}.`,
                    type: 'info',
                    category: 'VISIT',
                    referenceId: uuid,
                    link: 'NotificacoesAlertas',
                });
            } catch {
                // Não bloqueia agendamento offline
            }
        }

        return { success: true, uuid, visit: payload };
    },

    async completeVisit(uuid) {
        if (!uuid) throw new Error('UUID da visita é obrigatório.');
        const now = new Date().toISOString();
        await executeQuery(
            `UPDATE technical_visits SET status = 'CONCLUIDA', sync_status = 0, last_updated = ? WHERE uuid = ?`,
            [now, uuid]
        );
        await SyncWorker.enqueue('technical_visits', 'UPDATE', uuid, {
            uuid,
            status: 'CONCLUIDA',
            last_updated: now,
        });
        return { success: true, uuid };
    },
};

export default TechnicalVisitService;
