// LibraryServices.js - Centralized intelligence layer for autocompletes, recent selections, favorites, and quick add triggers
import AsyncStorage from '@react-native-async-storage/async-storage';
import { executeQuery, insertCliente, insertCadastro, insertCultura } from '../database/database';
import { getSupabase } from './supabase';
import { v4 as uuidv4 } from 'uuid';

// Helper for upper casing search/inputs to match the AgroGB DB constraints
const up = (text) => text ? text.toString().toUpperCase().trim() : '';

// Generic Local Storage Helper for Recents & Favorites (com TTL de 7 dias — LGPD Art. 15-16)
const STORAGE_LIST_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const StorageHelper = {
    async getList(key) {
        try {
            const data = await AsyncStorage.getItem(key);
            if (!data) return [];
            const parsed = JSON.parse(data);
            if (Array.isArray(parsed)) return parsed;
            if (parsed && Array.isArray(parsed.items)) {
                if (Date.now() - Number(parsed.cachedAt || 0) > STORAGE_LIST_TTL_MS) {
                    await AsyncStorage.removeItem(key).catch(() => {});
                    return [];
                }
                return parsed.items;
            }
            return [];
        } catch (e) {
            console.error(`Error reading ${key} from AsyncStorage:`, e?.message || 'erro');
            return [];
        }
    },

    async addRecent(key, item) {
        try {
            let list = await this.getList(key);
            // Deduplicate: remove if already present, insert at the top
            list = list.filter(i => i.uuid !== item.uuid);
            list.unshift(item);
            if (list.length > 8) list.pop(); // Cap at 8 items
            await AsyncStorage.setItem(key, JSON.stringify({ items: list, cachedAt: Date.now() }));
            return list;
        } catch (e) {
            console.error(`Error adding recent to ${key}:`, e?.message || 'erro');
            return [];
        }
    },

    async toggleFavorite(key, item) {
        try {
            let list = await this.getList(key);
            const exists = list.some(i => i.uuid === item.uuid);
            if (exists) {
                list = list.filter(i => i.uuid !== item.uuid);
            } else {
                list.push(item);
            }
            await AsyncStorage.setItem(key, JSON.stringify({ items: list, cachedAt: Date.now() }));
            return list;
        } catch (e) {
            console.error(`Error toggling favorite in ${key}:`, e?.message || 'erro');
            return [];
        }
    }
};

// 1. CLIENT LIBRARY SERVICE
export const ClientLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const sql = `SELECT * FROM v2_clientes WHERE is_deleted = 0 AND (nome LIKE ? OR telefone LIKE ?) ORDER BY nome ASC LIMIT 15`;
        const res = await executeQuery(sql, [`%${cleanQuery}%`, `%${cleanQuery}%`]);
        const rows = [];
        for (let i = 0; i < res.rows.length; i++) {
            const row = res.rows.item(i);
            rows.push({ ...row, uuid: row.uuid || row.id });
        }
        return rows;
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_clients');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_clients', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_clients');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_clients', item);
    },

    async quickAdd(nome, telefone = '', endereco = '', cpfCnpj = '', observacao = '') {
        if (!nome) throw new Error('Nome do cliente é obrigatório');
        const uuid = uuidv4();
        await insertCliente({
            uuid,
            nome: up(nome),
            telefone,
            endereco: up(endereco),
            cpf_cnpj: cpfCnpj,
            observacao: up(observacao),
        });
        return { uuid, id: uuid, nome: up(nome), telefone, endereco: up(endereco), cpf_cnpj: cpfCnpj, observacao: up(observacao) };
    }
};

// 2. PRODUCT / INSUMO LIBRARY SERVICE
export const ProductLibraryService = {
    async search(query, filterType = null) {
        const cleanQuery = up(query);
        let sql = `SELECT id AS uuid, id, nome, categoria AS tipo, unidade_medida AS unidade, principio_ativo, fabricante, observacao, fator_conversao, is_global, 0 AS preco_venda FROM v2_produtos WHERE is_deleted = 0 AND (nome LIKE ? OR principio_ativo LIKE ?)`;
        const params = [`%${cleanQuery}%`, `%${cleanQuery}%`];

        if (filterType) {
            sql += ` AND categoria = ?`;
            params.push(up(filterType));
        }

        sql += ` ORDER BY nome ASC LIMIT 15`;
        const res = await executeQuery(sql, params);
        const rows = [];
        const seen = new Set();
        for (let i = 0; i < res.rows.length; i++) {
            const r = res.rows.item(i);
            const key = up(r.nome);
            if (key) seen.add(key);
            rows.push(r);
        }

        // Mescla referências da Biblioteca Global (kb_products) quando houver busca e espaço na lista
        if (cleanQuery.length >= 2 && rows.length < 10) {
            try {
                const remote = await this.searchGlobal(cleanQuery, filterType);
                for (const item of remote) {
                    const key = up(item.nome);
                    if (!key || seen.has(key)) continue;
                    seen.add(key);
                    rows.push(item);
                    if (rows.length >= 15) break;
                }
            } catch {
                // Offline — mantém resultados locais
            }
        }
        return rows;
    },

    async searchGlobal(query, filterType = null) {
        const cleanQuery = up(query);
        try {
            const supabase = getSupabase();
            if (!supabase) return [];
            let q = supabase
                .from('kb_products')
                .select('id, name, category, manufacturer, principio_ativo, recommended_dose')
                .eq('scope', 'GLOBAL')
                .order('name', { ascending: true })
                .limit(15);
            if (cleanQuery) q = q.ilike('name', `%${cleanQuery}%`);
            if (filterType) q = q.eq('category', up(filterType));
            const { data, error } = await q;
            if (error || !Array.isArray(data)) return [];
            return data.map((row) => ({
                uuid: String(row.id),
                id: String(row.id),
                kb_product_id: String(row.id),
                nome: up(row.name),
                tipo: up(row.category || 'INSUMO'),
                unidade: 'UN',
                fabricante: up(row.manufacturer || ''),
                principio_ativo: up(row.principio_ativo || ''),
                dose_recomendada: row.recommended_dose || '',
                is_global: 1,
                preco_venda: 0,
            }));
        } catch {
            return [];
        }
    },

    async importEntity(item) {
        if (!item?.nome) return item;
        const now = new Date().toISOString();
        const id = String(item.id || item.uuid || uuidv4());
        try {
            await insertCadastro({
                uuid: id,
                nome: up(item.nome),
                categoria: up(item.tipo || item.categoria || 'INSUMO'),
                unidade_medida: up(item.unidade || item.unidade_medida || 'UN'),
                fabricante: up(item.fabricante || ''),
                principio_ativo: up(item.principio_ativo || ''),
                dose_recomendada: item.dose_recomendada || '',
                is_global: 1,
                status_aprovacao: 'APROVADO',
                created_at: now,
            });
        } catch {
            // Item já existe localmente
        }
        return { ...item, uuid: id, id };
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_products');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_products', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_products');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_products', item);
    },

    async quickAdd(nome, tipo = 'INSUMO', unidade = 'KG', principioAtivo = '', precoVenda = 0) {
        if (!nome) throw new Error('Nome do produto é obrigatório');
        const uuid = uuidv4();
        const now = new Date().toISOString();
        await insertCadastro({
            uuid,
            nome: up(nome),
            tipo: up(tipo),
            categoria: up(tipo),
            unidade: up(unidade),
            unidade_medida: up(unidade),
            principio_ativo: up(principioAtivo),
        });
        try {
            const payload = JSON.stringify({
                id: uuid,
                nome: up(nome),
                categoria: up(tipo),
                unidade_medida: up(unidade),
                principio_ativo: up(principioAtivo),
                last_updated: now,
                is_deleted: 0,
            });
            await executeQuery(
                `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, 'v2_produtos', ?, 'INSERT', ?, 'PENDENTE', 0, ?)`,
                [uuidv4(), uuid, payload, now],
                { skipAudit: true }
            );
        } catch (e) {
            console.log('Erro ao enfileirar v2_produtos no outbox:', e);
        }
        // Garantir que exista no estoque
        try {
            await executeQuery(`INSERT OR IGNORE INTO estoque (produto, quantidade, last_updated, is_deleted) VALUES (?, 0, ?, 0)`, [up(nome), now]);
        } catch (e) {
            console.log('Erro ao criar estoque para novo cadastro:', e);
        }
        return { uuid, id: uuid, nome: up(nome), unidade: up(unidade), tipo: up(tipo), principio_ativo: up(principioAtivo), preco_venda: precoVenda };
    }
};

// 3. TALHÃO / ÁREA LIBRARY SERVICE (Canônico fields com fallback talhoes)
export const TalhaoLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const rows = [];
        const seen = new Set();
        try {
            // Busca prioritária na entidade canônica V2 (fields + farms)
            const sqlFields = `
                SELECT fl.uuid, fl.nome, fl.area as area_ha, f.nome as fazenda_nome, 'field' as origem 
                FROM fields fl 
                LEFT JOIN farms f ON fl.farm_uuid = f.uuid 
                WHERE fl.is_deleted = 0 AND fl.nome LIKE ? 
                ORDER BY fl.nome ASC LIMIT 15
            `;
            const resFields = await executeQuery(sqlFields, [`%${cleanQuery}%`]);
            for (let i = 0; i < resFields.rows.length; i++) {
                const r = resFields.rows.item(i);
                const key = up(r.nome);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    rows.push(r);
                }
            }
        } catch (errFields) {
            console.log('Fallback para talhoes legado:', errFields.message);
        }

        // Mescla áreas cadastradas via Cadastro Geral (v2_produtos categoria='AREA')
        try {
            const resCadArea = await executeQuery(
                `SELECT id AS uuid, id, nome, fator_conversao AS area_ha, 'cadastro' AS origem FROM v2_produtos WHERE is_deleted = 0 AND categoria = 'AREA' AND nome LIKE ? ORDER BY nome ASC LIMIT 15`,
                [`%${cleanQuery}%`]
            );
            for (let i = 0; i < resCadArea.rows.length; i++) {
                const r = resCadArea.rows.item(i);
                const key = up(r.nome);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    rows.push(r);
                }
            }
        } catch {
            // Ignora caso coluna não exista
        }

        // Mescla também a tabela legada talhoes (garante que nenhum talhão suma entre telas)
        try {
            const sql = `SELECT uuid, nome, area_ha, observacao, 'talhao' as origem FROM talhoes WHERE is_deleted = 0 AND nome LIKE ? ORDER BY nome ASC LIMIT 15`;
            const res = await executeQuery(sql, [`%${cleanQuery}%`]);
            for (let i = 0; i < res.rows.length; i++) {
                const r = res.rows.item(i);
                const key = up(r.nome);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    rows.push(r);
                }
            }
        } catch {
            // Ignora caso tabela talhoes não exista
        }

        rows.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        return rows.slice(0, 20);
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_talhoes');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_talhoes', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_talhoes');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_talhoes', item);
    },

    async quickAdd(nome, areaHa = 0, observacao = '') {
        if (!nome) throw new Error('Nome do talhão é obrigatório');
        const uuid = uuidv4();
        const now = new Date().toISOString();
        
        // Verifica se existe alguma fazenda cadastrada para associar em fields
        try {
            const resFarms = await executeQuery('SELECT uuid FROM farms WHERE is_deleted = 0 LIMIT 1');
            if (resFarms.rows.length > 0) {
                const farmUuid = resFarms.rows.item(0).uuid;
                await executeQuery(
                    `INSERT INTO fields (uuid, farm_uuid, nome, area, source_platform, last_updated, sync_status, is_deleted) 
                     VALUES (?, ?, ?, ?, 'mobile', ?, 0, 0)`,
                    [uuid, farmUuid, up(nome), parseFloat(areaHa) || 0, now]
                );
                // Injeta na outbox
                const payload = JSON.stringify({ uuid, farm_uuid: farmUuid, nome: up(nome), area: parseFloat(areaHa) || 0 });
                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, 'fields', ?, 'INSERT', ?, 'PENDENTE', ?)`,
                    [uuidv4(), uuid, payload, now]
                );
            }
        } catch (errField) {
            console.log('Erro ao salvar quickAdd em fields:', errField.message);
        }

        // Grava também em talhoes para manter compatibilidade com módulos não migrados
        const sqlLegacy = `INSERT INTO talhoes (uuid, nome, area_ha, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, 0, 0)`;
        await executeQuery(sqlLegacy, [uuid, up(nome), parseFloat(areaHa) || 0, up(observacao), now]);

        return { uuid, nome: up(nome), area_ha: areaHa, observacao: up(observacao) };
    }
};

// 4. CROP / CULTURA LIBRARY SERVICE
export const CropLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const rows = [];
        const seen = new Set();
        try {
            const sqlV2 = `SELECT id AS uuid, id, nome, variedade, unidade_medida AS unidade, status FROM v2_culturas WHERE is_deleted = 0 AND nome LIKE ? ORDER BY nome ASC LIMIT 15`;
            const resV2 = await executeQuery(sqlV2, [`%${cleanQuery}%`]);
            for (let i = 0; i < resV2.rows.length; i++) {
                const r = resV2.rows.item(i);
                const key = up(r.nome);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    rows.push(r);
                }
            }
        } catch (errV2) {
            console.log('Fallback para culturas legado:', errV2.message);
        }
        // Mescla culturas e sementes cadastradas via Cadastro Geral
        try {
            const sqlProd = `SELECT id AS uuid, id, nome, categoria AS tipo, unidade_medida AS unidade FROM v2_produtos WHERE is_deleted = 0 AND categoria IN ('CULTURA', 'SEMENTES') AND nome LIKE ? ORDER BY nome ASC LIMIT 15`;
            const resProd = await executeQuery(sqlProd, [`%${cleanQuery}%`]);
            for (let i = 0; i < resProd.rows.length; i++) {
                const r = resProd.rows.item(i);
                const key = up(r.nome);
                if (key && !seen.has(key)) {
                    seen.add(key);
                    rows.push(r);
                }
            }
        } catch {
            // Ignora
        }
        if (rows.length > 0) return rows;

        const sql = `SELECT * FROM culturas WHERE is_deleted = 0 AND nome LIKE ? ORDER BY nome ASC LIMIT 15`;
        const res = await executeQuery(sql, [`%${cleanQuery}%`]);
        for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
        return rows;
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_crops');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_crops', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_crops');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_crops', item);
    },

    async quickAdd(nome, observacao = '') {
        if (!nome) throw new Error('Nome da cultura é obrigatório');
        const uuid = uuidv4();
        try {
            await insertCultura({
                uuid,
                nome: up(nome),
                variedade: up(observacao),
                ciclo_dias: 0,
                quantidade: 0,
                unidade_medida: 'PÉS',
                data_plantio: new Date().toISOString().split('T')[0],
                status: 'ATIVO',
            });
        } catch (errV2) {
            console.log('Fallback para insert em culturas legado:', errV2.message);
            const sql = `INSERT INTO culturas (uuid, nome, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, 0, 0)`;
            await executeQuery(sql, [uuid, up(nome), up(observacao), new Date().toISOString()]);
        }
        return { uuid, id: uuid, nome: up(nome), observacao: up(observacao) };
    }
};

// 5. RECIPE LIBRARY SERVICE
export const RecipeLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const sql = `
            SELECT DISTINCT c.id AS uuid, c.id, c.nome, c.unidade_medida AS unidade, c.categoria AS tipo
            FROM v2_produtos c
            JOIN receitas r ON c.id = r.produto_pai_uuid
            WHERE c.is_deleted = 0 AND c.nome LIKE ?
            ORDER BY c.nome ASC LIMIT 15
        `;
        const res = await executeQuery(sql, [`%${cleanQuery}%`]);
        const rows = [];
        for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
        return rows;
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_recipes');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_recipes', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_recipes');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_recipes', item);
    },

    async getRecipeItems(paiUuid) {
        const sql = `
            SELECT r.*, c.nome as nome_filho, c.unidade_medida as unidade_filho
            FROM receitas r
            JOIN v2_produtos c ON r.item_filho_uuid = c.id
            WHERE r.produto_pai_uuid = ?
        `;
        const res = await executeQuery(sql, [paiUuid]);
        const rows = [];
        for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
        return rows;
    },

    async quickAdd(nomePai, itemsArray = []) {
        if (!nomePai) throw new Error('Nome da receita principal é obrigatório');

        const uuid = uuidv4();
        // 1. Criar o item Pai em v2_produtos via insertCadastro
        await insertCadastro({
            uuid,
            nome: up(nomePai),
            unidade_medida: 'UNID',
            categoria: 'PRODUTO',
        });

        // 2. Criar os itens filhos vinculados na receita
        for (const item of itemsArray) {
            await executeQuery(
                `INSERT INTO receitas (produto_pai_uuid, item_filho_uuid, quantidade, last_updated, sync_status) VALUES (?, ?, ?, ?, 0)`,
                [uuid, item.filhoUuid, parseFloat(item.quantidade) || 0, new Date().toISOString()]
            );
        }

        return { uuid, id: uuid, nome: up(nomePai), itemsCount: itemsArray.length };
    }
};

// 6. FORNECEDOR LIBRARY SERVICE
export const FornecedorLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const sql = `SELECT * FROM fornecedores WHERE is_deleted = 0 AND (nome LIKE ? OR contato LIKE ?) ORDER BY nome ASC LIMIT 15`;
        const res = await executeQuery(sql, [`%${cleanQuery}%`, `%${cleanQuery}%`]);
        const rows = [];
        for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
        return rows;
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_suppliers');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_suppliers', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_suppliers');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_suppliers', item);
    },

    async quickAdd(nome, contato = '', telefone = '', email = '', observacao = '') {
        if (!nome) throw new Error('Nome do fornecedor é obrigatório');
        const uuid = uuidv4();
        const sql = `INSERT INTO fornecedores (uuid, nome, contato, telefone, email, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)`;
        await executeQuery(sql, [uuid, up(nome), up(contato), telefone, email, up(observacao), new Date().toISOString()]);
        return { uuid, nome: up(nome), contato: up(contato), telefone, email, observacao: up(observacao) };
    }
};

// 7. COST CENTER / CATEGORY LIBRARY SERVICE
export const CostCenterLibraryService = {
    async search(query) {
        const cleanQuery = up(query);
        const sql = `SELECT * FROM cost_categories WHERE is_deleted = 0 AND name LIKE ? ORDER BY name ASC LIMIT 15`;
        const res = await executeQuery(sql, [`%${cleanQuery}%`]);
        const rows = [];
        for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
        return rows;
    },

    async getRecents() {
        return await StorageHelper.getList('agrogb_recents_cost_centers');
    },

    async addRecent(item) {
        return await StorageHelper.addRecent('agrogb_recents_cost_centers', item);
    },

    async getFavorites() {
        return await StorageHelper.getList('agrogb_favorites_cost_centers');
    },

    async toggleFavorite(item) {
        return await StorageHelper.toggleFavorite('agrogb_favorites_cost_centers', item);
    },

    async quickAdd(nome, tipo = 'variavel') {
        if (!nome) throw new Error('Nome do centro de custo é obrigatório');
        const sql = `INSERT INTO cost_categories (name, type, is_default, is_deleted, created_at) VALUES (?, ?, 0, 0, ?)`;
        await executeQuery(sql, [up(nome), tipo.toLowerCase(), new Date().toISOString()]);
        
        // Obter o registro criado (SQLite auto-increment id)
        const check = await executeQuery('SELECT * FROM cost_categories WHERE name = ? AND is_deleted = 0', [up(nome)]);
        return check.rows.length > 0 ? check.rows.item(0) : { name: up(nome), type: tipo };
    }
};
