import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    ScrollView,
    Platform,
    ActivityIndicator,
    RefreshControl,
    Modal,
    TextInput,
    Image,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery, insertCadernoNota } from '../../database/database';
import { getSupabase } from '../../services/supabase';
import { NotificationService } from '../../services/notificationService';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';

const FILTERS = ['TODOS', 'APLICAÇÃO', 'COLHEITA', 'PLANTIO', 'ANOTAÇÃO'];
const QUICK_TAGS = ['Deficiência', 'Praga', 'Doença', 'Estresse hídrico', 'Rotina', 'Maturação'];

export default function AgronomistCadernoScreen({ route, navigation }) {
    const { clientId, clientName } = route?.params || {};
    const { user } = useAuth();
    const { colors, isDark } = useTheme();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [timeline, setTimeline] = useState([]);
    const [filter, setFilter] = useState('TODOS');

    // Modal de nova anotação com foto
    const [modalVisible, setModalVisible] = useState(false);
    const [noteText, setNoteText] = useState('');
    const [fotoUri, setFotoUri] = useState(null);
    const [selectedField, setSelectedField] = useState(null);
    const [selectedTag, setSelectedTag] = useState('');
    const [sendAsMessage, setSendAsMessage] = useState(Boolean(clientId));
    const [fields, setFields] = useState([]);
    const [saving, setSaving] = useState(false);

    // Visualizador de foto em tela cheia
    const [fullscreenPhoto, setFullscreenPhoto] = useState(null);

    const THEME = useMemo(() => ({
        bg: colors?.background ?? colors?.bg ?? (isDark ? '#0B1220' : '#F8FAFC'),
        surface: colors?.surface ?? colors?.card ?? (isDark ? '#1E293B' : '#FFFFFF'),
        muted: colors?.surfaceMuted ?? (isDark ? '#0F172A' : '#F1F5F9'),
        text: colors?.textPrimary ?? (isDark ? '#F8FAFC' : '#0F172A'),
        textSub: colors?.textSecondary ?? (isDark ? '#CBD5E1' : '#475569'),
        border: colors?.border ?? (isDark ? '#334155' : '#E2E8F0'),
        primary: colors?.primary ?? (isDark ? '#4ADE80' : '#15803D'),
        onPrimary: colors?.onPrimary ?? (isDark ? '#052E16' : '#FFFFFF'),
        amber: isDark ? '#FBBF24' : '#B45309',
        amberBg: isDark ? '#451A03' : '#FEF3C7',
        greenBg: isDark ? '#14532D' : '#DCFCE7',
    }), [colors, isDark]);

    const loadFields = useCallback(async () => {
        const list = [];
        try {
            const supabase = getSupabase();
            if (supabase && clientId) {
                const { data: farms } = await supabase.from('farms').select('id').eq('owner_id', clientId);
                const farmIds = (farms || []).map((f) => f.id).filter(Boolean);
                if (farmIds.length > 0) {
                    const { data: remoteFields } = await supabase
                        .from('fields')
                        .select('id, nome')
                        .in('farm_id', farmIds)
                        .order('nome', { ascending: true });
                    (remoteFields || []).forEach((f) => {
                        list.push({ uuid: String(f.id), nome: f.nome || 'Talhão' });
                    });
                }
            }
        } catch {
            // Usa fallback local
        }
        if (list.length === 0) {
            try {
                const res = await executeQuery(
                    `SELECT uuid, nome FROM fields WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY nome ASC LIMIT 40`
                );
                for (let i = 0; i < (res?.rows?.length || 0); i++) {
                    const row = res.rows.item(i);
                    if (row?.uuid) list.push({ uuid: String(row.uuid), nome: row.nome || 'Talhão' });
                }
            } catch {
                // Sem talhões locais
            }
        }
        setFields(list);
    }, [clientId]);

    const loadTimeline = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const entries = [];
            const seenKeys = new Set();

            // 1. Aplicações locais (inclui flag fora-do-plano e talhão unificado fields/talhoes)
            try {
                const resApp = await executeQuery(
                    `SELECT a.uuid, a.produto_nome, a.dose_ha, a.data, a.praga_alvo,
                            a.fora_do_plano, a.recommendation_uuid, a.cultura,
                            COALESCE(f.nome, t.nome, a.talhao_nome, 'Talhão') AS talhao_nome
                     FROM aplicacoes a
                     LEFT JOIN fields f ON a.talhao_uuid = f.uuid
                     LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid
                     WHERE (a.is_deleted = 0 OR a.is_deleted IS NULL)
                     ORDER BY a.data DESC LIMIT 40`
                );
                for (let i = 0; i < resApp.rows.length; i++) {
                    const row = resApp.rows.item(i);
                    const key = `app-${row.uuid}`;
                    if (seenKeys.has(key)) continue;
                    seenKeys.add(key);
                    const foraDoPlano = Number(row.fora_do_plano) === 1 || String(row.praga_alvo || '').includes('FORA DO PLANO');
                    entries.push({
                        uuid: key,
                        tipo: 'APLICAÇÃO',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.produto_nome || 'Produto'} • Dose: ${row.dose_ha ?? 0}/ha`,
                        observacao: `Talhão: ${row.talhao_nome}${row.cultura ? ` • Cultura: ${row.cultura}` : ''}${row.praga_alvo ? ` • Alvo: ${row.praga_alvo}` : ''}`,
                        foraDoPlano,
                        conformePlano: !foraDoPlano && Boolean(row.recommendation_uuid),
                    });
                }
            } catch {
                // Ignora se tabela local ainda não existir
            }

            // 2. Aplicações remotas no Supabase (quando vinculado e online)
            try {
                const supabase = getSupabase();
                if (supabase && clientId) {
                    const { data: remoteApps } = await supabase
                        .from('aplicacoes')
                        .select('uuid, produto_nome, dose_ha, data, praga_alvo')
                        .eq('user_id', clientId)
                        .eq('is_deleted', 0)
                        .order('data', { ascending: false })
                        .limit(40);
                    if (Array.isArray(remoteApps)) {
                        for (const row of remoteApps) {
                            const key = `app-${row.uuid}`;
                            if (seenKeys.has(key)) continue;
                            seenKeys.add(key);
                            const foraDoPlano = String(row.praga_alvo || '').toUpperCase().includes('FORA DO PLANO');
                            entries.push({
                                uuid: key,
                                tipo: 'APLICAÇÃO',
                                data: row.data || new Date().toISOString(),
                                descricao: `${row.produto_nome || 'Produto'} • Dose: ${row.dose_ha ?? 0}/ha`,
                                observacao: row.praga_alvo ? `Alvo: ${row.praga_alvo}` : 'Aplicação registrada pelo produtor.',
                                foraDoPlano,
                                conformePlano: !foraDoPlano,
                            });
                        }
                    }
                }
            } catch {
                // Offline ou RLS — mantém registros locais
            }

            // 3. Notas de visita locais (caderno_notas com foto, talhão e tag)
            try {
                const resNotas = clientId
                    ? await executeQuery(
                        `SELECT * FROM caderno_notas WHERE (is_deleted = 0 OR is_deleted IS NULL) AND (client_id = ? OR client_id IS NULL) ORDER BY data DESC LIMIT 40`,
                        [clientId]
                    )
                    : await executeQuery(
                        `SELECT * FROM caderno_notas WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY data DESC LIMIT 40`
                    );
                for (let i = 0; i < (resNotas?.rows?.length || 0); i++) {
                    const row = resNotas.rows.item(i);
                    const key = `nota-${row.uuid}`;
                    if (seenKeys.has(key)) continue;
                    seenKeys.add(key);
                    entries.push({
                        uuid: key,
                        rawUuid: row.uuid,
                        tipo: 'ANOTAÇÃO',
                        data: row.data || new Date().toISOString(),
                        descricao: row.praga_doenca_tag ? `Visita • ${row.praga_doenca_tag}` : 'Anotação de Visita',
                        observacao: row.observacao || '',
                        foto_uri: row.foto_uri || null,
                        field_uuid: row.field_uuid || null,
                        talhao_nome: row.talhao_nome || null,
                        praga_doenca_tag: row.praga_doenca_tag || null,
                    });
                }
            } catch {
                // Schema local mínimo pré-migração
            }

            // 4. Notas remotas no Supabase (privadas por cliente vinculado)
            try {
                const supabase = getSupabase();
                if (supabase && clientId) {
                    const { data: remoteNotas } = await supabase
                        .from('caderno_notas')
                        .select('uuid, observacao, data, foto_uri, field_id, talhao_nome, praga_doenca_tag')
                        .eq('client_id', clientId)
                        .eq('is_deleted', 0)
                        .order('data', { ascending: false })
                        .limit(40);
                    if (Array.isArray(remoteNotas)) {
                        for (const row of remoteNotas) {
                            const key = `nota-${row.uuid}`;
                            if (seenKeys.has(key)) continue;
                            seenKeys.add(key);
                            entries.push({
                                uuid: key,
                                rawUuid: row.uuid,
                                tipo: 'ANOTAÇÃO',
                                data: row.data || new Date().toISOString(),
                                descricao: row.praga_doenca_tag ? `Visita • ${row.praga_doenca_tag}` : 'Anotação de Visita',
                                observacao: row.observacao || '',
                                foto_uri: row.foto_uri || null,
                                field_uuid: row.field_id || null,
                                talhao_nome: row.talhao_nome || null,
                                praga_doenca_tag: row.praga_doenca_tag || null,
                            });
                        }
                    }
                }
            } catch {
                // Offline ou tabela ainda não migrada no Supabase
            }

            // 5. Colheitas e plantios locais (apenas quantidades — zero R$)
            try {
                const resCol = await executeQuery(
                    `SELECT uuid, cultura, produto, quantidade, data, observacao FROM colheitas WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY data DESC LIMIT 20`
                );
                for (let i = 0; i < (resCol?.rows?.length || 0); i++) {
                    const row = resCol.rows.item(i);
                    entries.push({
                        uuid: `col-${row.uuid}`,
                        tipo: 'COLHEITA',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.produto || row.cultura || 'Colheita'} (${row.quantidade || 0} kg)`,
                        observacao: row.observacao || '',
                    });
                }
            } catch {
                // Ignora
            }

            try {
                const resPl = await executeQuery(
                    `SELECT uuid, cultura, quantidade_pes, data, observacao FROM plantio WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY data DESC LIMIT 20`
                );
                for (let i = 0; i < (resPl?.rows?.length || 0); i++) {
                    const row = resPl.rows.item(i);
                    entries.push({
                        uuid: `pl-${row.uuid}`,
                        tipo: 'PLANTIO',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.cultura || 'Plantio'} (${row.quantidade_pes || 0} pés)`,
                        observacao: row.observacao || '',
                    });
                }
            } catch {
                // Ignora
            }

            entries.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
            setTimeline(entries);
        } catch (err) {
            console.error('[AgronomistCaderno] Erro ao carregar timeline:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clientId]);

    useEffect(() => {
        loadTimeline();
        loadFields();
    }, [loadTimeline, loadFields]);

    const pickPhoto = async (useCamera) => {
        try {
            if (useCamera) {
                const perm = await ImagePicker.requestCameraPermissionsAsync();
                if (!perm.granted) {
                    Alert.alert('Permissão', 'Permita o acesso à câmera para tirar fotos da visita.');
                    return;
                }
                const res = await ImagePicker.launchCameraAsync({
                    mediaTypes: ImagePicker.MediaTypeOptions.Images,
                    quality: 0.65,
                    allowsEditing: false,
                });
                if (!res.canceled && res.assets?.[0]?.uri) {
                    setFotoUri(res.assets[0].uri);
                }
            } else {
                const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                if (!perm.granted) {
                    Alert.alert('Permissão', 'Permita o acesso à galeria para anexar fotos.');
                    return;
                }
                const res = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ImagePicker.MediaTypeOptions.Images,
                    quality: 0.65,
                    allowsEditing: false,
                });
                if (!res.canceled && res.assets?.[0]?.uri) {
                    setFotoUri(res.assets[0].uri);
                }
            }
        } catch (err) {
            Alert.alert('Foto', err?.message || 'Não foi possível selecionar a imagem.');
        }
    };

    const handleSaveNote = async () => {
        if (!noteText.trim()) {
            Alert.alert('Atenção', 'Escreva o que você observou na visita.');
            return;
        }
        setSaving(true);
        try {
            let latitude = null;
            let longitude = null;
            try {
                const perm = await Location.requestForegroundPermissionsAsync();
                if (perm.granted) {
                    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
                    latitude = pos?.coords?.latitude ?? null;
                    longitude = pos?.coords?.longitude ?? null;
                }
            } catch {
                // GPS é opcional offline
            }

            const noteUuid = uuidv4();
            const nowIso = new Date().toISOString();
            const payload = {
                uuid: noteUuid,
                observacao: noteText.trim(),
                data: nowIso,
                client_id: clientId || null,
                agronomist_id: user?.id || null,
                field_uuid: selectedField?.uuid || null,
                talhao_nome: selectedField?.nome || null,
                foto_uri: fotoUri || null,
                praga_doenca_tag: selectedTag || null,
                latitude,
                longitude,
            };

            await insertCadernoNota(payload);

            // Best-effort sync remoto no Supabase (não bloqueia uso offline)
            try {
                const supabase = getSupabase();
                if (supabase && user?.id) {
                    await supabase.from('caderno_notas').insert([{
                        uuid: noteUuid,
                        user_id: clientId || user.id,
                        agronomist_id: user.id,
                        client_id: clientId || null,
                        field_id: selectedField?.uuid || null,
                        talhao_nome: selectedField?.nome || null,
                        observacao: noteText.trim().toUpperCase(),
                        foto_uri: fotoUri || null,
                        praga_doenca_tag: selectedTag || null,
                        latitude,
                        longitude,
                        data: nowIso,
                        last_updated: nowIso,
                        is_deleted: 0,
                    }]);
                }
            } catch {
                // Fila offline já salva localmente
            }

            // Fase 3: envia como recado em v2_notifications quando marcado
            if (sendAsMessage && clientId && user?.id) {
                try {
                    await NotificationService.createAndSendNotification({
                        recipientId: clientId,
                        senderId: user.id,
                        title: selectedTag ? `Recado da Visita • ${selectedTag}` : 'Recado da Visita Técnica',
                        message: `${selectedField?.nome ? `[${selectedField.nome}] ` : ''}${noteText.trim()}`,
                        type: 'info',
                        category: 'VISIT_NOTE',
                        referenceId: noteUuid,
                        link: 'NotificacoesAlertas',
                    });
                } catch {
                    // Best-effort offline
                }
            }

            setModalVisible(false);
            setNoteText('');
            setFotoUri(null);
            setSelectedField(null);
            setSelectedTag('');
            setSendAsMessage(Boolean(clientId));
            await loadTimeline(true);
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Não foi possível salvar a anotação.');
        } finally {
            setSaving(false);
        }
    };

    const filtered = useMemo(() => {
        if (filter === 'TODOS') return timeline;
        return timeline.filter((item) => item.tipo === filter);
    }, [timeline, filter]);

    const formatDate = (iso) => {
        try {
            return new Date(iso).toLocaleDateString('pt-BR');
        } catch {
            return String(iso || '').slice(0, 10);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: THEME.bg }]}>
            <View style={[styles.header, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { backgroundColor: THEME.muted }]}>
                    <Ionicons name="arrow-back" size={22} color={THEME.text} />
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.headerTitle, { color: THEME.text }]}>Caderno de Visita</Text>
                    <Text style={[styles.headerSub, { color: THEME.textSub }]}>{clientName || 'Fazenda selecionada'}</Text>
                </View>
                <TouchableOpacity
                    style={[styles.addHeaderBtn, { backgroundColor: THEME.primary }]}
                    onPress={() => setModalVisible(true)}
                    accessibilityLabel="Nova anotação de visita"
                >
                    <Ionicons name="add" size={24} color={THEME.onPrimary} />
                </TouchableOpacity>
            </View>

            {/* FILTROS */}
            <View style={[styles.filterBar, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
                    {FILTERS.map((f) => {
                        const active = filter === f;
                        return (
                            <TouchableOpacity
                                key={f}
                                onPress={() => setFilter(f)}
                                style={[
                                    styles.filterChip,
                                    { borderColor: active ? THEME.primary : THEME.border, backgroundColor: active ? THEME.primary : THEME.muted },
                                ]}
                            >
                                <Text style={[styles.filterText, { color: active ? THEME.onPrimary : THEME.textSub }]}>{f}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={THEME.primary} />
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadTimeline(true)} tintColor={THEME.primary} />}
                >
                    {filtered.length === 0 ? (
                        <View style={[styles.emptyBox, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                            <Ionicons name="book-outline" size={38} color={THEME.textSub} />
                            <Text style={[styles.emptyTitle, { color: THEME.text }]}>Nenhum registro ainda</Text>
                            <Text style={[styles.emptySub, { color: THEME.textSub }]}>
                                Toque em + para anotar a visita e anexar fotos direto do campo (funciona sem internet).
                            </Text>
                        </View>
                    ) : (
                        filtered.map((item) => (
                            <View key={item.uuid} style={[styles.card, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                                <View style={styles.cardTop}>
                                    <View style={[styles.typeBadge, { backgroundColor: THEME.muted }]}>
                                        <Text style={[styles.typeText, { color: THEME.primary }]}>{item.tipo}</Text>
                                    </View>
                                    {item.foraDoPlano ? (
                                        <View style={[styles.planBadge, { backgroundColor: THEME.amberBg }]}>
                                            <Text style={[styles.planText, { color: THEME.amber }]}>FORA DO PLANO</Text>
                                        </View>
                                    ) : item.conformePlano ? (
                                        <View style={[styles.planBadge, { backgroundColor: THEME.greenBg }]}>
                                            <Text style={[styles.planText, { color: THEME.primary }]}>CONFORME PLANO</Text>
                                        </View>
                                    ) : null}
                                    <Text style={[styles.dateText, { color: THEME.textSub }]}>{formatDate(item.data)}</Text>
                                </View>

                                <Text style={[styles.cardTitle, { color: THEME.text }]}>{item.descricao}</Text>
                                {item.talhao_nome ? (
                                    <Text style={[styles.metaLine, { color: THEME.textSub }]}>
                                        <Ionicons name="location-outline" size={13} color={THEME.textSub} /> {item.talhao_nome}
                                    </Text>
                                ) : null}
                                {item.observacao ? (
                                    <Text style={[styles.cardObs, { color: THEME.textSub }]}>{item.observacao}</Text>
                                ) : null}

                                {item.foto_uri ? (
                                    <TouchableOpacity onPress={() => setFullscreenPhoto(item.foto_uri)} activeOpacity={0.9}>
                                        <Image source={{ uri: item.foto_uri }} style={styles.thumb} />
                                    </TouchableOpacity>
                                ) : null}

                                {item.tipo === 'ANOTAÇÃO' ? (
                                    <TouchableOpacity
                                        style={[styles.draftBtn, { borderColor: THEME.primary }]}
                                        onPress={() => navigation.navigate('CreateRecommendation', {
                                            clientId,
                                            clientName,
                                            draftNote: item.observacao,
                                            fieldUuid: item.field_uuid || null,
                                            fieldName: item.talhao_nome || '',
                                        })}
                                    >
                                        <Ionicons name="flask-outline" size={15} color={THEME.primary} />
                                        <Text style={[styles.draftBtnText, { color: THEME.primary }]}>Gerar rascunho de recomendação</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ))
                    )}
                </ScrollView>
            )}

            {/* MODAL NOVA ANOTAÇÃO COM FOTO */}
            <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalBackdrop}>
                    <View style={[styles.modalSheet, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: THEME.text }]}>Nova Anotação de Visita</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Ionicons name="close" size={24} color={THEME.textSub} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false}>
                            <Text style={[styles.inputLabel, { color: THEME.textSub }]}>O que foi observado *</Text>
                            <TextInput
                                style={[styles.textArea, { backgroundColor: THEME.muted, borderColor: THEME.border, color: THEME.text }]}
                                placeholder="Ex: Folhas com leve amarelecimento na parte baixa do talhão..."
                                placeholderTextColor={THEME.textSub}
                                value={noteText}
                                onChangeText={setNoteText}
                                multiline
                                numberOfLines={4}
                                textAlignVertical="top"
                            />

                            {/* FOTO */}
                            <Text style={[styles.inputLabel, { color: THEME.textSub }]}>Foto da visita (opcional)</Text>
                            <View style={styles.photoBtnRow}>
                                <TouchableOpacity style={[styles.photoBtn, { backgroundColor: THEME.muted, borderColor: THEME.border }]} onPress={() => pickPhoto(true)}>
                                    <Ionicons name="camera-outline" size={18} color={THEME.primary} />
                                    <Text style={[styles.photoBtnText, { color: THEME.text }]}>Tirar foto</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.photoBtn, { backgroundColor: THEME.muted, borderColor: THEME.border }]} onPress={() => pickPhoto(false)}>
                                    <Ionicons name="images-outline" size={18} color={THEME.primary} />
                                    <Text style={[styles.photoBtnText, { color: THEME.text }]}>Galeria</Text>
                                </TouchableOpacity>
                            </View>
                            {fotoUri ? (
                                <View style={styles.previewWrap}>
                                    <Image source={{ uri: fotoUri }} style={styles.previewImg} />
                                    <TouchableOpacity style={styles.removePhotoBtn} onPress={() => setFotoUri(null)}>
                                        <Ionicons name="close-circle" size={26} color="#EF4444" />
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {/* TALHÃO */}
                            {fields.length > 0 ? (
                                <>
                                    <Text style={[styles.inputLabel, { color: THEME.textSub }]}>Talhão (opcional)</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                        {fields.map((f) => {
                                            const active = selectedField?.uuid === f.uuid;
                                            return (
                                                <TouchableOpacity
                                                    key={f.uuid}
                                                    onPress={() => setSelectedField(active ? null : f)}
                                                    style={[
                                                        styles.tagChip,
                                                        { borderColor: active ? THEME.primary : THEME.border, backgroundColor: active ? THEME.primary : THEME.muted },
                                                    ]}
                                                >
                                                    <Text style={[styles.tagChipText, { color: active ? THEME.onPrimary : THEME.text }]}>{f.nome}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                </>
                            ) : null}

                            {/* TAG RÁPIDA DE PRAGA / DOENÇA */}
                            <Text style={[styles.inputLabel, { color: THEME.textSub }]}>Categoria rápida (opcional)</Text>
                            <View style={styles.tagsWrap}>
                                {QUICK_TAGS.map((tag) => {
                                    const active = selectedTag === tag;
                                    return (
                                        <TouchableOpacity
                                            key={tag}
                                            onPress={() => setSelectedTag(active ? '' : tag)}
                                            style={[
                                                styles.tagChip,
                                                { borderColor: active ? THEME.primary : THEME.border, backgroundColor: active ? THEME.primary : THEME.muted },
                                            ]}
                                        >
                                            <Text style={[styles.tagChipText, { color: active ? THEME.onPrimary : THEME.text }]}>{tag}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {clientId ? (
                                <TouchableOpacity
                                    style={[
                                        styles.msgToggle,
                                        {
                                            backgroundColor: sendAsMessage ? THEME.greenBg : THEME.muted,
                                            borderColor: sendAsMessage ? THEME.primary : THEME.border,
                                        },
                                    ]}
                                    onPress={() => setSendAsMessage((prev) => !prev)}
                                >
                                    <Ionicons
                                        name={sendAsMessage ? 'checkbox' : 'square-outline'}
                                        size={20}
                                        color={sendAsMessage ? THEME.primary : THEME.textSub}
                                    />
                                    <Text style={[styles.msgToggleText, { color: THEME.text }]}>
                                        Enviar como recado ao produtor
                                    </Text>
                                </TouchableOpacity>
                            ) : null}

                            <TouchableOpacity
                                style={[styles.saveBtn, { backgroundColor: THEME.primary, opacity: saving ? 0.7 : 1 }]}
                                onPress={handleSaveNote}
                                disabled={saving}
                            >
                                <Ionicons name="checkmark-circle-outline" size={20} color={THEME.onPrimary} />
                                <Text style={[styles.saveBtnText, { color: THEME.onPrimary }]}>
                                    {saving ? 'Salvando...' : 'Salvar Anotação'}
                                </Text>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* FOTO EM TELA CHEIA */}
            <Modal visible={Boolean(fullscreenPhoto)} transparent animationType="fade" onRequestClose={() => setFullscreenPhoto(null)}>
                <View style={styles.fullBackdrop}>
                    <TouchableOpacity style={styles.fullClose} onPress={() => setFullscreenPhoto(null)}>
                        <Ionicons name="close" size={30} color="#FFF" />
                    </TouchableOpacity>
                    {fullscreenPhoto ? (
                        <Image source={{ uri: fullscreenPhoto }} style={styles.fullImage} resizeMode="contain" />
                    ) : null}
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: Platform.OS === 'android' ? 40 : 14,
        paddingBottom: 14,
        borderBottomWidth: 1,
    },
    backBtn: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    addHeaderBtn: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '800' },
    headerSub: { fontSize: 12, fontWeight: '600', marginTop: 1 },
    filterBar: { borderBottomWidth: 1, paddingVertical: 10 },
    filterContent: { paddingHorizontal: 16, gap: 8 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
    filterText: { fontSize: 12, fontWeight: '800' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 16, paddingBottom: 48 },
    emptyBox: { alignItems: 'center', padding: 32, borderRadius: 18, borderWidth: 1, marginTop: 20 },
    emptyTitle: { fontSize: 16, fontWeight: '800', marginTop: 10 },
    emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
    card: { borderRadius: 16, padding: 15, marginBottom: 12, borderWidth: 1 },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    typeText: { fontSize: 10, fontWeight: '900' },
    planBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    planText: { fontSize: 10, fontWeight: '900' },
    dateText: { marginLeft: 'auto', fontSize: 11, fontWeight: '600' },
    cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
    metaLine: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
    cardObs: { fontSize: 13, lineHeight: 19 },
    thumb: { width: '100%', height: 180, borderRadius: 12, marginTop: 10 },
    draftBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingVertical: 9, marginTop: 12 },
    draftBtnText: { fontSize: 12, fontWeight: '800' },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    modalSheet: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderTopWidth: 1 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    modalTitle: { fontSize: 18, fontWeight: '800' },
    inputLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', marginTop: 14, marginBottom: 8 },
    textArea: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 100, fontSize: 15 },
    photoBtnRow: { flexDirection: 'row', gap: 10 },
    photoBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, borderWidth: 1 },
    photoBtnText: { fontSize: 13, fontWeight: '700' },
    previewWrap: { position: 'relative', marginTop: 12 },
    previewImg: { width: '100%', height: 180, borderRadius: 12 },
    removePhotoBtn: { position: 'absolute', top: 6, right: 6, backgroundColor: '#FFF', borderRadius: 14 },
    chipScroll: { marginBottom: 4 },
    tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tagChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, marginRight: 6 },
    tagChipText: { fontSize: 12, fontWeight: '700' },
    msgToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, marginTop: 16 },
    msgToggleText: { fontSize: 13, fontWeight: '700' },
    saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 15, marginTop: 22, marginBottom: 12 },
    saveBtnText: { fontSize: 15, fontWeight: '800' },
    fullBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
    fullClose: { position: 'absolute', top: 48, right: 20, zIndex: 10, padding: 8 },
    fullImage: { width: '100%', height: '80%' },
});
