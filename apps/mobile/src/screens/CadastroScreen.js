import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, SectionList, TouchableOpacity, Modal, TextInput, Alert, ScrollView, Dimensions, FlatList, KeyboardAvoidingView, Platform, Animated, PanResponder } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { insertCadastro, getCadastro, deleteCadastro, updateCadastro, insertReceita, getReceita, deleteItemReceita, executeQuery, insertCultura } from '../database/database';
import { getSupabase } from '../services/supabase';
import { consumeCadastroCallback } from '../utils/cadastroBridge';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

// Design System
import Card from '../components/common/Card';
import AgroButton from '../components/common/AgroButton';
import AgroInput from '../components/common/AgroInput';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
import { BaseInternalScreen, AgroAddButton, AgroStateView, useAgroColors } from '../design-system';

const { width } = Dimensions.get('window');

// --- CONFIGURAÇÃO DE CATEGORIAS (UX) ---
const CATEGORIES = {
    // Categorias de Ouro - Não remover (Manejo e Saúde)
    BIOESTIMULANTES: { label: 'Bioestimulantes / Aminoácidos', icon: 'leaf', color: '#16A34A', bg: '#DCFCE7', fields: ['composicao', 'fabricante', 'dose'] },
    NUTRICAO_MINERAL: { label: 'Nutrição Mineral (Cálcio / Boro / Micronutrientes)', icon: 'flask', color: '#06B6D4', bg: '#ECFEFF', fields: ['composicao', 'nutrientes', 'fabricante', 'dose'] },
    SAUDE_ANIMAL: { label: 'Saúde Animal / Vacinas / Medicamentos', icon: 'medical', color: '#DC2626', bg: '#FEE2E2', fields: ['principio', 'fabricante', 'dose', 'bula'] },

    // Categorias Padrão
    FERTILIZANTES: { label: 'Fertilizantes', icon: 'leaf-outline', color: '#16A34A', bg: '#DCFCE7', fields: ['composicao', 'nutrientes', 'fabricante', 'dose', 'bula'] },
    DEFENSIVOS: { label: 'Defensivos Agrícolas', icon: 'flask-outline', color: '#DC2626', bg: '#FEE2E2', fields: ['principio', 'classe', 'fabricante', 'dose', 'bula'] },
    BIOLOGICOS: { label: 'Insumos Biológicos', icon: 'bug-outline', color: '#8B5CF6', bg: '#F5F3FF', fields: ['principio', 'fabricante', 'dose', 'bula'] },
    ADJUVANTES: { label: 'Adjuvantes', icon: 'color-filter-outline', color: '#EC4899', bg: '#FDF2F8', fields: ['fabricante', 'dose'] },
    CORRETIVOS: { label: 'Corretivos de Solo', icon: 'grid-outline', color: '#F59E0B', bg: '#FEF3C7', fields: ['composicao', 'nutrientes', 'fabricante'] },
    NUTRI_FOLIAR: { label: 'Nutrição Foliar', icon: 'water-outline', color: '#06B6D4', bg: '#ECFEFF', fields: ['composicao', 'nutrientes', 'fabricante', 'dose', 'bula'] },
    SEMENTES: { label: 'Sementes / Mudas', icon: 'rose-outline', color: '#10B981', bg: '#ECFDF5', fields: ['fabricante'] },
    
    // Legado e estruturais
    DEFENSIVO: { label: 'Defensivo Agrícola', icon: 'flask-outline', color: '#DC2626', bg: '#FEE2E2', fields: ['principio', 'classe', 'fabricante', 'dose', 'bula'] },
    FERTILIZANTE: { label: 'Fertilizante / Adubo', icon: 'leaf-outline', color: '#16A34A', bg: '#DCFCE7', fields: ['composicao', 'nutrientes', 'fabricante', 'dose'] },
    NUTRIENTE: { label: 'Nutriente / Corretivo', icon: 'water-outline', color: '#CA8A04', bg: '#FEF9C3', fields: ['composicao', 'nutrientes'] },
    EMBALAGEM: { label: 'Embalagem / Caixa', icon: 'cube-outline', color: '#4B5563', bg: '#F3F4F6' },
    INSUMO: { label: 'Insumo Geral', icon: 'construct-outline', color: '#6366F1', bg: '#E0E7FF', fields: ['fabricante'] },
    CULTURA: { label: 'Cultura (Plantio)', icon: 'nutrition-outline', color: '#15803D', bg: '#DCFCE7' },
    PRODUTO: { label: 'Produto (Venda)', icon: 'cart-outline', color: '#2563EB', bg: '#DBEAFE', preCheck: ['vendavel'] },
    AREA: { label: 'Área / Talhão', icon: 'map-outline', color: '#059669', bg: '#D1FAE5' },
    MAQUINA: { label: 'Máquina / Veículo', icon: 'car-sport-outline', color: '#2563EB', bg: '#DBEAFE', fields: ['fabricante'] },
    FERRAMENTA: { label: 'Ferramenta / Peça / Pneu', icon: 'hammer-outline', color: '#475569', bg: '#F1F5F9', fields: ['fabricante'] }
};

const MARKET_STANDARDS = [
    { label: 'Area / Talhão', unit: 'HA', weight: '1' },
    { label: 'Cx Morango Padrão', unit: 'CX', weight: '1.2' },
    { label: 'Cx Tomate (K)', unit: 'CX', weight: '20' },
    { label: 'Cx Legumes', unit: 'CX', weight: '12' },
    { label: 'Saco Adubo', unit: 'SC', weight: '50' },
    { label: 'Galão Pequeno', unit: 'LT', weight: '5' },
    { label: 'Unitário', unit: 'UNI', weight: '1' }
];


// --- BOTTOM SHEET COMPONENT ---
const BottomSheet = ({ visible, onClose, children, title }) => {
    const { theme } = useTheme();
    const isDark = theme?.theme_mode === 'dark';
    const bgColor = isDark ? '#111827' : '#FFFFFF';
    const textColor = isDark ? '#F9FAFB' : '#1F2937';
    
    const screenHeight = Dimensions.get('window').height;
    const [animVisible, setAnimVisible] = useState(visible);
    const panY = useRef(new Animated.Value(screenHeight)).current;

    useEffect(() => {
        if (visible) {
            setAnimVisible(true);
            Animated.spring(panY, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 4,
            }).start();
        } else {
            Animated.timing(panY, {
                toValue: screenHeight,
                duration: 300,
                useNativeDriver: true,
            }).start(() => setAnimVisible(false));
        }
    }, [visible]);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: (evt, gestureState) => gestureState.dy > 5,
            onPanResponderMove: (evt, gestureState) => {
                if (gestureState.dy > 0) {
                    panY.setValue(gestureState.dy);
                }
            },
            onPanResponderRelease: (evt, gestureState) => {
                if (gestureState.dy > 100 || gestureState.vy > 0.5) {
                    onClose();
                } else {
                    Animated.spring(panY, {
                        toValue: 0,
                        useNativeDriver: true,
                        bounciness: 4,
                    }).start();
                }
            },
        })
    ).current;

    if (!animVisible) return null;

    return (
        <Modal transparent visible={animVisible} animationType="fade" onRequestClose={onClose}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
                <Animated.View style={[{ backgroundColor: bgColor, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: Platform.OS === 'ios' ? 30 : 10, maxHeight: screenHeight * 0.85 }, { transform: [{ translateY: panY }] }]}>
                    <View {...panResponder.panHandlers} style={{ height: 35, justifyContent: 'center', alignItems: 'center', width: '100%' }}>
                        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#D1D5DB' }} />
                    </View>
                    <View style={{ paddingHorizontal: 15, paddingBottom: 20 }}>
                        {title && <Text style={{ fontSize: 16, fontWeight: '900', color: textColor, textAlign: 'center', marginBottom: 25, letterSpacing: 1 }}>{title}</Text>}
                        {children}
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
};
export default function CadastroScreen({ navigation, route = {} }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { theme } = useTheme();
    const isDark = theme?.theme_mode === 'dark';
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [globalSuggestions, setGlobalSuggestions] = useState([]);

    // Modais
    const [modalVisible, setModalVisible] = useState(false);
    const [categoryModalVisible, setCategoryModalVisible] = useState(false);
    const [obsModalVisible, setObsModalVisible] = useState(false);
    const [assistantVisible, setAssistantVisible] = useState(false);
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    // Form Item
    const [editingItem, setEditingItem] = useState(null);
    const [nome, setNome] = useState('');
    const [unidade, setUnidade] = useState('KG');
    const [tipo, setTipo] = useState('INSUMO');
    const [observacao, setObservacao] = useState('');
    const [fator, setFator] = useState('1');
    const [estocavel, setEstocavel] = useState(true);
    const [vendavel, setVendavel] = useState(false);

    // Form Extended
    const [principioAtivo, setPrincipioAtivo] = useState('');
    const [classeToxicologica, setClasseToxicologica] = useState('');
    const [composicao, setComposicao] = useState('');
    const [precoVenda, setPrecoVenda] = useState('');
    const [precoUnitario, setPrecoUnitario] = useState('');

    // V8.0 Cadastro Rico
    const [fabricante, setFabricante] = useState('');
    const [nutrientes, setNutrientes] = useState('');
    const [dosePadrao, setDosePadrao] = useState('');
    const [bulaTexto, setBulaTexto] = useState('');

    // Form Receita
    const [recipeModalVisible, setRecipeModalVisible] = useState(false);
    const [currentRecipe, setCurrentRecipe] = useState([]);
    const [addIngModal, setAddIngModal] = useState(false);
    const [selectedIng, setSelectedIng] = useState(null);
    const [qtdIng, setQtdIng] = useState('');

    useEffect(() => { loadData(); }, []);

    useEffect(() => {
        const params = route?.params;
        if (!params?.autoOpenCreate) return;
        resetForm();
        const requestedTipo = params.initialTipo && CATEGORIES[params.initialTipo] ? params.initialTipo : 'PRODUTO';
        setTipo(requestedTipo);
        if (requestedTipo === 'AREA') setUnidade('HA');
        if (requestedTipo === 'PRODUTO') setVendavel(true);
        if (params.initialSearch) setNome(String(params.initialSearch).toUpperCase());
        setModalVisible(true);
    }, [route?.params?.autoOpenCreate, route?.params?.initialTipo, route?.params?.initialSearch]);

    useEffect(() => {
        if (!modalVisible || editingItem) {
            setGlobalSuggestions([]);
            return undefined;
        }
        const term = nome.trim();
        if (term.length < 2) {
            setGlobalSuggestions([]);
            return undefined;
        }
        let active = true;
        const timer = setTimeout(async () => {
            const byKey = new Map();
            try {
                const localRes = await executeQuery(
                    `SELECT id, nome, categoria, unidade_medida, fabricante, principio_ativo, dose_recomendada
                     FROM v2_produtos
                     WHERE is_deleted = 0 AND is_global = 1 AND nome LIKE ?
                     ORDER BY nome ASC LIMIT 6`,
                    [`%${term.toUpperCase()}%`]
                );
                for (let i = 0; i < localRes.rows.length; i++) {
                    const row = localRes.rows.item(i);
                    const key = String(row.nome || '').trim().toUpperCase();
                    if (key && !byKey.has(key)) byKey.set(key, row);
                }
            } catch {
                // Offline ou sem itens globais cacheados
            }
            try {
                const supabase = getSupabase();
                if (supabase) {
                    const { data: kbRows } = await supabase
                        .from('kb_products')
                        .select('id, name, category, manufacturer, principio_ativo, recommended_dose')
                        .eq('scope', 'GLOBAL')
                        .ilike('name', `%${term}%`)
                        .limit(6);
                    if (Array.isArray(kbRows)) {
                        for (const kb of kbRows) {
                            const key = String(kb.name || '').trim().toUpperCase();
                            if (!key || byKey.has(key)) continue;
                            byKey.set(key, {
                                id: String(kb.id),
                                nome: key,
                                categoria: String(kb.category || 'INSUMO').toUpperCase(),
                                unidade_medida: 'UN',
                                fabricante: kb.manufacturer || '',
                                principio_ativo: kb.principio_ativo || '',
                                dose_recomendada: kb.recommended_dose || '',
                            });
                        }
                    }
                }
            } catch {
                // Offline — usa apenas sugestões locais
            }
            if (active) {
                setGlobalSuggestions(Array.from(byKey.values()).slice(0, 6));
            }
        }, 250);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [modalVisible, editingItem, nome]);

    const loadData = async () => {
        setLoading(true);
        try {
            const raw = await getCadastro();
            const normalized = (raw || []).map((row) => ({
                ...row,
                id: row.id || row.uuid,
                uuid: row.uuid || row.id,
                tipo: String(row.categoria || row.tipo || 'INSUMO').toUpperCase(),
                unidade: String(row.unidade_medida || row.unidade || 'UN').toUpperCase(),
                dose_padrao: row.dose_recomendada || row.dose_padrao || '',
                composicao: row.composicao_npk || row.composicao || '',
            }));
            setItems(normalized);
        } catch (e) { } finally { setLoading(false); }
    };

    const handleSave = async () => {
        if (!nome.trim()) return Alert.alert('Ops!', 'Dê um nome ao item.');
        try {
            const now = new Date().toISOString();
            const itemId = editingItem ? (editingItem.id || editingItem.uuid) : uuidv4();
            const cleanNome = nome.trim().toUpperCase();
            const cleanFab = fabricante.trim().toUpperCase();
            const cleanPA = principioAtivo.trim().toUpperCase();
            const cleanDose = dosePadrao.trim().toUpperCase();
            const data = {
                id: itemId,
                uuid: itemId,
                nome: cleanNome,
                unidade,
                unidade_medida: unidade,
                tipo,
                categoria: tipo,
                observacao: observacao.toUpperCase(),
                fator_conversao: parseFloat(fator) || 1,
                estocavel: estocavel ? 1 : 0,
                vendavel: vendavel ? 1 : 0,
                principio_ativo: cleanPA,
                classe_toxicologica: classeToxicologica.toUpperCase(),
                composicao: composicao.toUpperCase(),
                composicao_npk: composicao.toUpperCase(),
                preco_venda: parseFloat(precoVenda) || 0,
                preco_unitario: parseFloat(precoUnitario) || 0,
                fabricante: cleanFab,
                nutrientes: nutrientes.toUpperCase(),
                dose_padrao: cleanDose,
                dose_recomendada: cleanDose,
                bula_texto: bulaTexto,
                bula_url: '',
                status_aprovacao: 'LOCAL',
            };

            let createdResult = { ...data };

            if (editingItem) {
                await updateCadastro(data);
                Alert.alert('Sucesso', 'Item atualizado!');
            } else {
                await insertCadastro(data);

                // Enfileira v2_produtos no outbox de sincronização
                try {
                    const prodPayload = JSON.stringify({
                        id: itemId,
                        nome: cleanNome,
                        categoria: tipo,
                        unidade_medida: unidade,
                        fabricante: cleanFab || null,
                        principio_ativo: cleanPA || null,
                        dose_recomendada: cleanDose || null,
                        fator_conversao: data.fator_conversao,
                        status_aprovacao: 'LOCAL',
                        is_global: false,
                        is_deleted: 0,
                        last_updated: now,
                    });
                    await executeQuery(
                        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, 'v2_produtos', ?, 'INSERT', ?, 'PENDENTE', 0, ?)`,
                        [uuidv4(), itemId, prodPayload, now],
                        { skipAudit: true }
                    );
                } catch {
                    // Continua mesmo se fila falhar em ambiente restrito
                }

                // Se for ÁREA / TALHÃO, espelha na tabela canônica fields (+ talhoes legado)
                if (tipo === 'AREA') {
                    try {
                        let targetFarmUuid = route?.params?.farmId || null;
                        if (!targetFarmUuid) {
                            const fRes = await executeQuery('SELECT uuid FROM farms WHERE is_deleted = 0 ORDER BY rowid ASC LIMIT 1');
                            if (fRes.rows.length > 0) targetFarmUuid = fRes.rows.item(0).uuid;
                        }
                        if (targetFarmUuid) {
                            const sessionJson = await AsyncStorage.getItem('user_session');
                            const session = sessionJson ? JSON.parse(sessionJson) : { id: 'unknown' };
                            const areaHa = parseFloat(fator) || 0;
                            await executeQuery(
                                `INSERT INTO fields (uuid, farm_uuid, nome, area, plant_count, source_platform, created_by, last_updated, sync_status, is_deleted)
                                 VALUES (?, ?, ?, ?, 0, 'mobile', ?, ?, 0, 0)`,
                                [itemId, targetFarmUuid, cleanNome, areaHa, session.id, now]
                            );
                            const fPayload = JSON.stringify({
                                uuid: itemId,
                                farm_uuid: targetFarmUuid,
                                nome: cleanNome,
                                area: areaHa,
                                plant_count: 0,
                                source_platform: 'mobile',
                                created_by: session.id,
                            });
                            await executeQuery(
                                `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, 'fields', ?, 'INSERT', ?, 'PENDENTE', 0, ?)`,
                                [uuidv4(), itemId, fPayload, now],
                                { skipAudit: true }
                            );
                            createdResult = { ...createdResult, uuid: itemId, farm_uuid: targetFarmUuid, area_ha: areaHa, origem: 'field' };
                        }
                    } catch (areaErr) {
                        console.log('Aviso ao espelhar área em fields:', areaErr?.message);
                    }
                    try {
                        await executeQuery(
                            `INSERT OR IGNORE INTO talhoes (uuid, nome, area_ha, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, 0, 0)`,
                            [itemId, cleanNome, parseFloat(fator) || 0, observacao.toUpperCase(), now]
                        );
                    } catch {
                        // Compatibilidade legado
                    }
                }

                // Se for CULTURA, espelha em v2_culturas (com fallback legado)
                if (tipo === 'CULTURA') {
                    try {
                        await insertCultura({
                            uuid: itemId,
                            nome: cleanNome,
                            variedade: observacao.toUpperCase(),
                            ciclo_dias: 0,
                            quantidade: 0,
                            unidade_medida: unidade || 'PÉS',
                            data_plantio: now.split('T')[0],
                            status: 'ATIVO',
                        });
                    } catch {
                        try {
                            await executeQuery(
                                `INSERT OR IGNORE INTO culturas (uuid, nome, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, 0, 0)`,
                                [itemId, cleanNome, observacao.toUpperCase(), now]
                            );
                        } catch {
                            // Compatibilidade legado
                        }
                    }
                }

                // Alimenta a Biblioteca Global (fila global_library_submissions — Ponto 3)
                try {
                    const submissionId = uuidv4();
                    let sentOnline = false;
                    const supabase = getSupabase();
                    if (supabase) {
                        const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: null }));
                        const userId = authData?.user?.id || null;
                        if (userId) {
                            const { data: kbDup } = await supabase
                                .from('kb_products')
                                .select('id')
                                .ilike('name', cleanNome)
                                .limit(1);
                            if (!kbDup || kbDup.length === 0) {
                                const { error: subErr } = await supabase.from('global_library_submissions').insert([{
                                    id: submissionId,
                                    user_id: userId,
                                    produto_id: itemId,
                                    nome: cleanNome,
                                    categoria: tipo,
                                    unidade_medida: unidade,
                                    fabricante: cleanFab || null,
                                    dose_recomendada: cleanDose || null,
                                    principio_ativo: cleanPA || null,
                                    status: 'PENDENTE_GLOBAL',
                                }]);
                                if (!subErr) sentOnline = true;
                            } else {
                                sentOnline = true;
                            }
                        }
                    }
                    if (!sentOnline) {
                        const subPayload = JSON.stringify({
                            id: submissionId,
                            produto_id: itemId,
                            nome: cleanNome,
                            categoria: tipo,
                            unidade_medida: unidade,
                            fabricante: cleanFab || null,
                            dose_recomendada: cleanDose || null,
                            principio_ativo: cleanPA || null,
                            status: 'PENDENTE_GLOBAL',
                        });
                        await executeQuery(
                            `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, 'global_library_submissions', ?, 'INSERT', ?, 'PENDENTE', 0, ?)`,
                            [uuidv4(), submissionId, subPayload, now],
                            { skipAudit: true }
                        );
                    }
                } catch {
                    // Submissão global não bloqueia o cadastro local
                }
            }

            setModalVisible(false);
            setGlobalSuggestions([]);
            resetForm();
            loadData();

            if (!editingItem && route?.params?.returnCallbackId) {
                consumeCadastroCallback(route.params.returnCallbackId, createdResult);
                navigation.goBack();
            } else if (!editingItem && route?.params?.returnTo) {
                navigation.goBack();
            }
        } catch (e) { Alert.alert('Erro', 'Falha ao salvar.'); }
    };

    const resetForm = () => {
        setEditingItem(null); setNome(''); setObservacao(''); setFator('1');
        setEstocavel(true); setVendavel(false); setUnidade('KG'); setTipo('INSUMO');
        setPrincipioAtivo(''); setClasseToxicologica(''); setComposicao(''); setPrecoVenda(''); setPrecoUnitario('');
        setFabricante(''); setNutrientes(''); setDosePadrao(''); setBulaTexto('');
    };

    const handleEdit = (item) => {
        setEditingItem(item); setNome(item.nome); setUnidade(item.unidade); setTipo(item.tipo);
        setObservacao(item.observacao || ''); setFator((item.fator_conversao || 1).toString());
        setEstocavel(item.estocavel === 1); setVendavel(item.vendavel === 1);
        setPrincipioAtivo(item.principio_ativo || ''); setClasseToxicologica(item.classe_toxicologica || '');
        setComposicao(item.composicao || ''); setPrecoVenda(item.preco_venda ? item.preco_venda.toString() : '');
        setPrecoUnitario(item.preco_unitario ? item.preco_unitario.toString() : '');
        setFabricante(item.fabricante || ''); setNutrientes(item.nutrientes || ''); 
        setDosePadrao(item.dose_padrao || ''); setBulaTexto(item.bula_texto || '');
        setModalVisible(true);
    };

    const handleDelete = (id) => {
        Alert.alert('Excluir', 'Remover item permanentemente do cadastro?', [
            { text: 'Não', style: 'cancel' }, 
            { text: 'Sim, Excluir', style: 'destructive', onPress: async () => { await deleteCadastro(id); loadData(); } }
        ]);
    };

    const selectCategory = (key) => {
        setTipo(key); setCategoryModalVisible(false);
        const cfg = CATEGORIES[key];
        if (cfg.preCheck?.includes('vendavel')) setVendavel(true);
    };

    const sections = Object.values(items.reduce((acc, item) => {
        if (!acc[item.tipo]) acc[item.tipo] = { title: item.tipo, data: [] };
        acc[item.tipo].data.push(item);
        return acc;
    }, {})).sort((a, b) => a.title.localeCompare(b.title));

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <View style={{ flex: 1 }}>
                <BaseInternalScreen
                    title="Cadastro"
                    subtitle="Produtos, áreas, insumos, máquinas e ferramentas"
                    roleLabel="Produtor"
                    onBack={() => navigation.goBack()}
                    scrollable={false}
                    state={loading ? 'loading' : 'success'}
                    contentContainerStyle={{ paddingTop: 6, paddingBottom: 0 }}
                    rightSlot={
                        <TouchableOpacity
                            style={styles.scanBtn}
                            onPress={() =>
                                navigation.navigate('Scanner', {
                                    onScanComplete: (data) => {
                                        setNome(data.nome);
                                        setTipo(data.tipo);
                                        setObservacao(data.observacao);
                                        setModalVisible(true);
                                    },
                                })
                            }
                        >
                            <Ionicons name="scan-outline" size={20} color="#FFF" />
                        </TouchableOpacity>
                    }
                >
                <SectionList
                    sections={sections}
                    keyExtractor={(item, idx) => String(item.id || item.uuid || idx)}
                    stickySectionHeadersEnabled={false}
                    contentContainerStyle={styles.listContent}
                    ListHeaderComponent={
                        items.length > 0 ? (
                            <AgroAddButton
                                title="Novo cadastro"
                                onPress={() => { resetForm(); setModalVisible(true); }}
                                style={styles.topAddBtn}
                            />
                        ) : null
                    }
                    renderSectionHeader={({ section: { title } }) => {
                        const cfg = CATEGORIES[title] || CATEGORIES.INSUMO;
                        return (
                            <View style={styles.sectionHeader}>
                                <View style={[styles.sectionIcon, { backgroundColor: cfg.color }]}>
                                    <Ionicons name={cfg.icon} size={14} color="#FFF" />
                                </View>
                                <Text style={[styles.sectionTitle, { color: cfg.color }]}>{cfg.label.toUpperCase()}</Text>
                            </View>
                        );
                    }}
                    renderItem={({ item }) => (
                        <TouchableOpacity 
                            style={[styles.compactListItem, { borderBottomColor: AGRO_COLORS.border }]} 
                            onPress={() => handleEdit(item)}
                            onLongPress={() => setSelectedItemActions(item)}
                        >
                            <View style={styles.compactListInner}>
                                <View style={{ flex: 1, paddingRight: 10 }}>
                                    <Text style={[styles.compactItemName, { color: AGRO_COLORS.textPrimary }]} numberOfLines={1}>{item.nome}</Text>
                                </View>
                                <View style={styles.compactTagRow}>
                                    <View style={styles.compactUnitBadge}><Text style={styles.compactUnitText}>{item.unidade}</Text></View>
                                    {item.estocavel === 1 && <View style={[styles.compactTag, { backgroundColor: AGRO_COLORS.primarySoftBg }]}><Text style={[styles.compactTagText, { color: AGRO_COLORS.primary }]}>EST.</Text></View>}
                                    {item.vendavel === 1 && <View style={[styles.compactTag, { backgroundColor: AGRO_COLORS.infoBg }]}><Text style={[styles.compactTagText, { color: AGRO_COLORS.info }]}>VEND.</Text></View>}
                                </View>
                            </View>
                        </TouchableOpacity>
                    )}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum item cadastrado"
                            description="Cadastre insumos, bioestimulantes, defensivos ou produtos finais da fazenda."
                            actionLabel="Novo cadastro"
                            onAction={() => { resetForm(); setModalVisible(true); }}
                        />
                    }
                />
                </BaseInternalScreen>

            {/* MODAL EDITOR PRINCIPAL */}
            <Modal visible={modalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{editingItem ? 'EDITAR ITEM' : 'NOVO ITEM'}</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={24} color="#6B7280" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={true} contentContainerStyle={{ paddingBottom: 40 }} style={{ flex: 1 }}>
                            <Text style={styles.inputLabel}>CATEGORIA / TIPO</Text>
                            <TouchableOpacity 
                                style={[styles.categorySelector, { borderColor: CATEGORIES[tipo]?.color || '#E5E7EB' }]} 
                                onPress={() => setCategoryModalVisible(true)}
                            >
                                <View style={styles.catInfo}>
                                    <View style={[styles.catIconBox, { backgroundColor: (CATEGORIES[tipo] || CATEGORIES.INSUMO).color + '20' }]}>
                                        <Ionicons name={(CATEGORIES[tipo] || CATEGORIES.INSUMO).icon} size={20} color={(CATEGORIES[tipo] || CATEGORIES.INSUMO).color} />
                                    </View>
                                    <Text style={[styles.catName, { color: (CATEGORIES[tipo] || CATEGORIES.INSUMO).color }]}>
                                        {(CATEGORIES[tipo] || CATEGORIES.INSUMO).label}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-down" size={20} color="#9CA3AF" />
                            </TouchableOpacity>

                            <AgroInput uppercase label="NOME DO ITEM" value={nome} onChangeText={setNome} placeholder="EX: FERTILIZANTE NPK 04-14-08" />

                            {!editingItem && globalSuggestions.length > 0 ? (
                                <View style={{ marginBottom: 12, padding: 10, borderRadius: 12, backgroundColor: AGRO_COLORS.primarySoftBg, borderWidth: 1, borderColor: AGRO_COLORS.primarySoftBorder }}>
                                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.primaryDarkText, marginBottom: 6 }}>
                                        SUGESTÕES DA BIBLIOTECA GLOBAL (TOQUE PARA USAR)
                                    </Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                                        {globalSuggestions.map((sug) => (
                                            <TouchableOpacity
                                                key={String(sug.id || sug.nome)}
                                                onPress={() => {
                                                    setNome(String(sug.nome || '').toUpperCase());
                                                    if (sug.categoria && CATEGORIES[sug.categoria]) setTipo(sug.categoria);
                                                    if (sug.fabricante) setFabricante(String(sug.fabricante).toUpperCase());
                                                    if (sug.principio_ativo) setPrincipioAtivo(String(sug.principio_ativo).toUpperCase());
                                                    if (sug.dose_recomendada) setDosePadrao(String(sug.dose_recomendada).toUpperCase());
                                                    setGlobalSuggestions([]);
                                                }}
                                                style={{ backgroundColor: AGRO_COLORS.surface, borderWidth: 1, borderColor: AGRO_COLORS.primarySoftBorder, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}
                                            >
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: AGRO_COLORS.textPrimary }}>{sug.nome}</Text>
                                                {sug.fabricante ? <Text style={{ fontSize: 10, color: AGRO_COLORS.textMuted }}>{sug.fabricante}</Text> : null}
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>
                                </View>
                            ) : null}

                            <View style={styles.unitSection}>
                                <Text style={styles.inputLabel}>UNIDADE DE MEDIDA</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.unitScroll}>
                                    {['KG', 'LT', 'CX', 'SC', 'UNI', 'HA'].map(u => (
                                        <TouchableOpacity 
                                            key={u} 
                                            onPress={() => setUnidade(u)} 
                                            style={[styles.unitChip, unidade === u && { backgroundColor: theme?.colors?.primary, borderColor: theme?.colors?.primary }]}
                                        >
                                            <Text style={[styles.unitChipText, unidade === u && { color: '#FFF' }]}>{u}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>

                            {CATEGORIES[tipo]?.fields?.includes('principio') && (
                                <Card style={styles.extraCard}>
                                    <Text style={styles.extraTitle}>DADOS TÉCNICOS</Text>
                                    <AgroInput uppercase label="PRINCÍPIO ATIVO" value={principioAtivo} onChangeText={setPrincipioAtivo} />
                                    <AgroInput uppercase label="CLASSE TOXICOLÓGICA" value={classeToxicologica} onChangeText={setClasseToxicologica} />
                                </Card>
                            )}

                            {CATEGORIES[tipo]?.fields?.includes('composicao') && (
                                <Card style={styles.extraCard}>
                                    <Text style={styles.extraTitle}>COMPOSIÇÃO QUÍMICA</Text>
                                    <AgroInput uppercase label="DETALHES DA COMPOSIÇÃO" value={composicao} onChangeText={setComposicao} multiline />
                                </Card>
                            )}
                            
                            {(CATEGORIES[tipo]?.fields?.some(f => ['fabricante', 'nutrientes', 'dose', 'bula'].includes(f))) && (
                                <Card style={styles.extraCard}>
                                    <Text style={styles.extraTitle}>FICHA TÉCNICA AVANÇADA</Text>
                                    {CATEGORIES[tipo]?.fields?.includes('fabricante') && (
                                        <AgroInput uppercase label="FABRICANTE / MARCA" value={fabricante} onChangeText={setFabricante} />
                                    )}
                                    {CATEGORIES[tipo]?.fields?.includes('nutrientes') && (
                                        <AgroInput uppercase label="NUTRIENTES PRINCIPAIS (Ex: NPK 10-10-10)" value={nutrientes} onChangeText={setNutrientes} />
                                    )}
                                    {CATEGORIES[tipo]?.fields?.includes('dose') && (
                                        <AgroInput uppercase label="DOSE PADRÃO RECOMENDADA (Ex: 2L/ha)" value={dosePadrao} onChangeText={setDosePadrao} />
                                    )}
                                    {CATEGORIES[tipo]?.fields?.includes('bula') && (
                                        <AgroInput uppercase label="RESUMO DA BULA / INDICAÇÕES" value={bulaTexto} onChangeText={setBulaTexto} multiline style={{ height: 80 }} />
                                    )}
                                </Card>
                            )}

                            <Card style={styles.extraCard}>
                                <Text style={styles.extraTitle}>FINANCEIRO E CUSTOS</Text>
                                <AgroInput label={`CUSTO UNITÁRIO / PREÇO DE COMPRA (R$/${unidade})`} value={precoUnitario} onChangeText={setPrecoUnitario} keyboardType="numeric" placeholder="Ex: 50.00" />
                                {(tipo === 'PRODUTO' || vendavel) && (
                                    <AgroInput label="PREÇO DE VENDA (R$)" value={precoVenda} onChangeText={setPrecoVenda} keyboardType="numeric" placeholder="Ex: 120.00" />
                                )}
                            </Card>

                            <View style={styles.factorSection}>
                                <Text style={styles.inputLabel}>PESO DA EMBALAGEM / FATOR</Text>
                                <View style={styles.factorRow}>
                                    <TextInput 
                                        style={styles.factorInput} 
                                        value={fator} 
                                        onChangeText={setFator} 
                                        keyboardType="numeric" 
                                    />
                                    <TouchableOpacity style={[styles.stdBtn, { backgroundColor: theme?.colors?.primary }]} onPress={() => setAssistantVisible(true)}>
                                        <Ionicons name="bulb-outline" size={18} color="#FFF" />
                                        <Text style={styles.stdBtnText}>PADRÕES</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.toggleRow}>
                                <TouchableOpacity style={[styles.toggleBox, estocavel && styles.toggleActive]} onPress={() => setEstocavel(!estocavel)}>
                                    <Ionicons name="cube-outline" size={18} color={estocavel ? '#FFF' : '#6B7280'} />
                                    <Text style={[styles.toggleText, estocavel && { color: '#FFF' }]}>ESTOCÁVEL</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.toggleBox, vendavel && styles.toggleActive]} onPress={() => setVendavel(!vendavel)}>
                                    <Ionicons name="cash-outline" size={18} color={vendavel ? '#FFF' : '#6B7280'} />
                                    <Text style={[styles.toggleText, vendavel && { color: '#FFF' }]}>VENDÁVEL</Text>
                                </TouchableOpacity>
                            </View>

                            {editingItem && tipo === 'PRODUTO' && (
                                <AgroButton 
                                    title="FICHA TÉCNICA / RECEITA" 
                                    onPress={() => { setRecipeModalVisible(true); loadRecipeData(editingItem.uuid); }}
                                    icon="construct-outline"
                                    variant="secondary"
                                    style={{ marginVertical: 15 }}
                                />
                            )}

                            <AgroInput uppercase label="OBSERVAÇÕES" value={observacao} onChangeText={setObservacao} multiline style={{ height: 100 }} />

                            <View style={styles.actionRow}>
                                <AgroButton title="SALVAR ITEM" onPress={handleSave} style={{ flex: 1 }} />
                                <AgroButton title="FECHAR" variant="secondary" onPress={() => setModalVisible(false)} style={{ flex: 1, marginLeft: 10 }} />
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL CATEGORIAS GRID (BOTTOM SHEET) */}
            <BottomSheet visible={categoryModalVisible} onClose={() => setCategoryModalVisible(false)} title="CATEGORIAS">
                <ScrollView showsVerticalScrollIndicator={false} bounces={true} contentContainerStyle={{ paddingBottom: 20 }}>
                    <View style={styles.catGrid}>

                            {Object.keys(CATEGORIES).filter(key => !['DEFENSIVO', 'FERTILIZANTE', 'NUTRIENTE'].includes(key)).map(key => {
                                const cat = CATEGORIES[key];
                                return (
                                    <TouchableOpacity key={key} style={styles.gridItem} onPress={() => selectCategory(key)}>
                                        <View style={[styles.gridIcon, { backgroundColor: cat.bg }]}>
                                            <Ionicons name={cat.icon} size={24} color={cat.color} />
                                        </View>
                                        <Text style={styles.gridLabel}>{cat.label}</Text>
                                    </TouchableOpacity>
                                )
                            })}
                            <TouchableOpacity style={styles.gridItem} onPress={() => { setCategoryModalVisible(false); Alert.alert('Solicitar', 'Sua solicitação de categoria foi enviada para análise!'); }}>
                                <View style={[styles.gridIcon, { backgroundColor: AGRO_COLORS.surfaceMuted, borderWidth: 1, borderColor: AGRO_COLORS.border, borderStyle: 'dashed' }]}>
                                    <Ionicons name="add" size={24} color="#9CA3AF" />
                                </View>
                                <Text style={[styles.gridLabel, { color: '#9CA3AF' }]}>Solicitar Categoria</Text>
                            </TouchableOpacity>
                        
                    </View>
                    <AgroButton title="CANCELAR" variant="secondary" onPress={() => setCategoryModalVisible(false)} />
                </ScrollView>
            </BottomSheet>

            {/* MODAL PADRÕES */}
            <Modal visible={assistantVisible} transparent animationType="fade">
                <View style={styles.overlayCenter}>
                    <Card style={styles.stdModal}>
                        <Text style={styles.modalTitleCenter}>PADRÕES DE MERCADO</Text>
                        <FlatList 
                            data={MARKET_STANDARDS} 
                            keyExtractor={i => i.label}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={true} 
                            renderItem={({ item }) => (
                                <TouchableOpacity style={styles.stdRow} onPress={() => { setUnidade(item.unit); setFator(item.weight); setAssistantVisible(false); }}>
                                    <Text style={styles.stdName}>{item.label}</Text>
                                    <View style={styles.stdBadge}><Text style={styles.stdValue}>{item.weight} {item.unit}</Text></View>
                                </TouchableOpacity>
                            )} 
                        />
                        <AgroButton title="FECHAR" variant="secondary" onPress={() => setAssistantVisible(false)} style={{ marginTop: 15 }} />
                    </Card>
                </View>
            </Modal>

            {/* MODAL RECEITA (FICHA TÉCNICA E COMPOSIÇÃO DE EMBALAGENS) */}
            <Modal visible={recipeModalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '80%' }]}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>FÓRMULA / RECEITA DE BAIXA</Text>
                                <Text style={{ fontSize: 11, color: '#6B7280', fontWeight: 'bold', marginTop: 4 }}>
                                    Para: {editingItem?.nome}
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => setRecipeModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={24} color="#6B7280" />
                            </TouchableOpacity>
                        </View>

                        <Text style={{ fontSize: 13, color: '#4B5563', marginBottom: 20, lineHeight: 18 }}>
                           Defina as embalagens ou insumos que devem dar baixa automaticamente do estoque na proporção correta sempre que 1 unidade deste produto for vendida.
                        </Text>

                        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
                            {currentRecipe.length === 0 ? (
                                <View style={{ padding: 30, alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 15, borderStyle: 'dashed', borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 20 }}>
                                    <Ionicons name="construct-outline" size={40} color="#9CA3AF" />
                                    <Text style={{ textAlign: 'center', marginTop: 10, color: '#9CA3AF', fontWeight: 'bold', fontSize: 13 }}>
                                        Nenhuma receita configurada.
                                    </Text>
                                    <Text style={{ textAlign: 'center', marginTop: 5, color: '#9CA3AF', fontSize: 11 }}>
                                        Ao vender este produto, será dada baixa direta de 1 unidade dele mesmo no estoque.
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ marginBottom: 20 }}>
                                    <Text style={styles.inputLabel}>INSUMOS VINCULADOS A ESTA VENDA</Text>
                                    {currentRecipe.map((rec) => (
                                        <View key={rec.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F9FAFB', padding: 15, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#F3F4F6' }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: '#E0E7FF', justifyContent: 'center', alignItems: 'center', marginRight: 10 }}>
                                                    <Ionicons name="cube-outline" size={18} color="#6366F1" />
                                                </View>
                                                <View>
                                                    <Text style={{ fontWeight: 'bold', color: '#1F2937', fontSize: 14 }}>{rec.nome_filho}</Text>
                                                    <Text style={{ fontSize: 11, color: '#6B7280' }}>Baixa proporcional</Text>
                                                </View>
                                            </View>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                                                <Text style={{ fontWeight: '800', color: '#10B981', fontSize: 15 }}>
                                                    {rec.quantidade} {rec.unidade_filho}
                                                </Text>
                                                <TouchableOpacity onPress={() => handleDeleteRecipeItem(rec.id)} style={{ padding: 5 }}>
                                                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}

                            <AgroButton 
                                title="ADICIONAR COMPONENTE / EMBALAGEM" 
                                onPress={() => setAddIngModal(true)}
                                icon="add"
                                style={{ marginTop: 10 }}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* SUBMODAL SELETOR DE COMPONENTE DA RECEITA */}
            <Modal visible={addIngModal} transparent animationType="fade">
                <View style={styles.overlayCenter}>
                    <Card style={{ padding: 25, width: '90%', maxHeight: '85%' }}>
                        <Text style={styles.modalTitleCenter}>VINCULAR EMBALAGEM / INSUMO</Text>
                        
                        <Text style={styles.inputLabel}>SELECIONE O COMPONENTE (ESTOQUE)</Text>
                        <ScrollView style={{ maxHeight: 200, marginBottom: 15, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 5 }}>
                            {items.filter(i => i.estocavel === 1 && i.uuid !== editingItem?.uuid).map(ing => (
                                <TouchableOpacity 
                                    key={ing.uuid} 
                                    onPress={() => setSelectedIng(ing)}
                                    style={{ padding: 12, backgroundColor: selectedIng?.uuid === ing.uuid ? '#D1FAE5' : 'transparent', borderRadius: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}
                                >
                                    <Text style={{ fontWeight: 'bold', color: selectedIng?.uuid === ing.uuid ? '#065F46' : '#374151', fontSize: 13 }}>{ing.nome}</Text>
                                    <Text style={{ fontSize: 10, color: '#6B7280', fontWeight: 'bold' }}>{ing.unidade}</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        {selectedIng && (
                            <View style={{ backgroundColor: '#F9FAFB', padding: 12, borderRadius: 12, marginBottom: 15 }}>
                                <Text style={{ fontSize: 11, color: '#6B7280', fontWeight: 'bold' }}>Selecionado:</Text>
                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#10B981', marginTop: 2 }}>{selectedIng.nome}</Text>
                            </View>
                        )}

                        <AgroInput 
                            label="QUANTIDADE DE BAIXA POR UNIDADE DO PRODUTO" 
                            value={qtdIng} 
                            onChangeText={setQtdIng} 
                            keyboardType="numeric" 
                            placeholder="Ex: 4 (para 4 cambucas por caixa)" 
                        />

                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                            <AgroButton title="CONFIRMAR" onPress={handleSaveRecipeItem} style={{ flex: 1 }} />
                            <AgroButton title="FECHAR" variant="secondary" onPress={() => { setAddIngModal(false); setSelectedIng(null); setQtdIng(''); }} style={{ flex: 1 }} />
                        </View>
                    </Card>
                </View>
            </Modal>

            {/* OPTIONS MODAL DE TOQUE LONGO */}
            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={CATEGORIES[selectedItemActions?.tipo]?.label || selectedItemActions?.tipo || ''}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions.id)}
                editLabel="Editar Item"
                deleteLabel="Excluir Item"
            />
            </View>
        </KeyboardAvoidingView>
    );

    async function handleSaveRecipeItem() {
        if (!selectedIng || !qtdIng) {
            return Alert.alert('Ops!', 'Selecione um insumo e informe a quantidade.');
        }
        try {
            await insertReceita(editingItem.uuid, selectedIng.uuid, parseFloat(qtdIng));
            Alert.alert('Sucesso', 'Componente adicionado à receita!');
            setSelectedIng(null);
            setQtdIng('');
            setAddIngModal(false);
            loadRecipeData(editingItem.uuid);
        } catch (e) {
            Alert.alert('Erro', 'Não foi possível adicionar o item à receita.');
        }
    }

    async function handleDeleteRecipeItem(id) {
        Alert.alert('Remover', 'Excluir este insumo da receita?', [
            { text: 'Não', style: 'cancel' },
            {
                text: 'Sim, Remover',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await deleteItemReceita(id);
                        loadRecipeData(editingItem.uuid);
                    } catch (e) {
                        Alert.alert('Erro', 'Falha ao remover o item.');
                    }
                }
            }
        ]);
    }

    async function loadRecipeData(paiUuid) {
        try { const data = await getReceita(paiUuid); setCurrentRecipe(data); } catch (e) { }
    }
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1 },
    header: { paddingTop: 50, paddingBottom: 25, paddingHorizontal: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
    headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    headerTitle: { fontSize: 16, fontWeight: '900', color: '#FFF', letterSpacing: 1 },
    headerSub: { fontSize: 11, color: 'rgba(255,255,255,0.8)', fontWeight: 'bold' },
    scanBtn: { backgroundColor: 'rgba(255,255,255,0.2)', padding: 8, borderRadius: 12 },
    listContent: { padding: 20, paddingBottom: 100 },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, marginTop: 20 },
    sectionIcon: { width: 24, height: 24, borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    sectionTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
    compactListItem: { paddingVertical: 12, paddingHorizontal: 5, borderBottomWidth: 1 },
    compactListInner: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    compactItemName: { fontSize: 13, fontWeight: '700' },
    compactTagRow: { flexDirection: 'row', gap: 4 },
    compactUnitBadge: { backgroundColor: AGRO_COLORS.surfaceMuted, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
    compactUnitText: { fontSize: 8, fontWeight: '900', color: AGRO_COLORS.textSecondary },
    compactTag: { paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
    compactTagText: { fontSize: 8, fontWeight: '900' },
    deleteBtn: { padding: 10 },
    topAddBtn: { marginBottom: 4 },
    overlay: { flex: 1, backgroundColor: AGRO_COLORS.modalOverlay, justifyContent: 'flex-end' },
    modalContent: { backgroundColor: AGRO_COLORS.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, flex: 1, maxHeight: '90%', padding: 25 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    modalTitle: { fontSize: 16, fontWeight: '900', color: AGRO_COLORS.textPrimary, letterSpacing: 1 },
    closeBtn: { backgroundColor: AGRO_COLORS.surfaceMuted, padding: 8, borderRadius: 12 },
    inputLabel: { fontSize: 10, fontWeight: '900', color: AGRO_COLORS.textMuted, marginBottom: 10, marginTop: 15, letterSpacing: 1 },
    categorySelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderWidth: 1, borderRadius: 15, backgroundColor: AGRO_COLORS.surfaceMuted },
    catInfo: { flexDirection: 'row', alignItems: 'center' },
    catIconBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    catName: { fontSize: 14, fontWeight: '800' },
    unitSection: { marginTop: 5 },
    unitScroll: { flexDirection: 'row' },
    unitChip: { paddingHorizontal: 15, paddingVertical: 10, borderRadius: 12, backgroundColor: AGRO_COLORS.surfaceMuted, marginRight: 10, borderWidth: 1, borderColor: AGRO_COLORS.border },
    unitChipText: { fontSize: 11, fontWeight: '900', color: AGRO_COLORS.textSecondary },
    extraCard: { marginTop: 15, padding: 15, backgroundColor: AGRO_COLORS.surfaceSoft || AGRO_COLORS.surfaceMuted, borderStyle: 'dashed' },
    extraTitle: { fontSize: 10, fontWeight: '900', color: AGRO_COLORS.textMuted, marginBottom: 15 },
    factorSection: { marginTop: 5 },
    factorRow: { flexDirection: 'row', gap: 10 },
    factorInput: { flex: 1, backgroundColor: AGRO_COLORS.inputBg || '#FFFFFF', borderWidth: 1, borderColor: AGRO_COLORS.borderInput, borderRadius: 15, padding: 12, fontSize: 15, fontWeight: '800', color: AGRO_COLORS.inputText || '#0F172A' },
    stdBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, borderRadius: 15, gap: 8 },
    stdBtnText: { color: '#FFF', fontWeight: '900', fontSize: 10 },
    toggleRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
    toggleBox: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderRadius: 15, backgroundColor: AGRO_COLORS.surfaceMuted, gap: 8 },
    toggleActive: { backgroundColor: '#15803D' },
    toggleText: { fontSize: 11, fontWeight: '900', color: AGRO_COLORS.textSecondary },
    actionRow: { flexDirection: 'row', marginTop: 30 },
    overlayCenter: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 10 },
    gridModal: { padding: 15 },
    modalTitleCenter: { fontSize: 16, fontWeight: '900', color: AGRO_COLORS.textPrimary, textAlign: 'center', marginBottom: 25, letterSpacing: 1 },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 25, justifyContent: 'center' },
    gridItem: { width: (width - 70) / 3, backgroundColor: AGRO_COLORS.surfaceMuted, padding: 10, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: AGRO_COLORS.border },
    gridIcon: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
    gridLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textSecondary, textAlign: 'center' },
    stdModal: { padding: 25, maxHeight: '80%' },
    stdRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: AGRO_COLORS.border },
    stdName: { fontSize: 14, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    stdBadge: { backgroundColor: AGRO_COLORS.surfaceMuted, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    stdValue: { fontSize: 11, fontWeight: '900', color: AGRO_COLORS.primary }
});
