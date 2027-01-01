import React, { useState, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { sendPushNotification } from '../../services/notificationService';
import { RecommendationService } from '../../services/RecommendationService';
import { useAuth } from '../../context/AuthContext';
import { useAgroColors } from '../../design-system';

export default function CreateRecommendationScreen({ route, navigation }) {
    const { user } = useAuth();
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { clientId, clientName, draftNote, fieldUuid, fieldName } = route?.params || {};

    const [farm, setFarm] = useState('');
    const [farmId, setFarmId] = useState(null);
    const [fieldList, setFieldList] = useState([]);
    const [productList, setProductList] = useState([]);
    const [selectedFieldUuid, setSelectedFieldUuid] = useState(fieldUuid || null);
    const [talhao, setTalhao] = useState(fieldName || '');
    const [cultura, setCultura] = useState('');
    const [instructions, setInstructions] = useState(draftNote || '');
    const [products, setProducts] = useState([{ id: Date.now().toString(), name: '', dosage: '' }]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const loadContext = async () => {
            if (!clientId) {
                setFarm(clientName || 'Produtor vinculado');
                return;
            }
            try {
                const { data: farmRow } = await supabase
                    .from('farms')
                    .select('id, nome')
                    .eq('owner_id', clientId)
                    .limit(1)
                    .single();
                if (farmRow) {
                    setFarm(farmRow.nome || clientName || 'Fazenda');
                    setFarmId(farmRow.id);

                    const { data: fieldsData } = await supabase
                        .from('fields')
                        .select('id, nome')
                        .eq('farm_id', farmRow.id)
                        .order('nome', { ascending: true });
                    if (Array.isArray(fieldsData)) {
                        setFieldList(fieldsData.map((f) => ({ uuid: String(f.id), nome: f.nome || 'Talhão' })));
                    }
                } else {
                    setFarm(clientName || 'Produtor vinculado');
                }
            } catch {
                setFarm(clientName || 'Produtor vinculado');
            }

            // Carrega produtos reais (v2_produtos) como sugestão rápida
            try {
                const resProd = await executeQuery(
                    `SELECT DISTINCT nome FROM v2_produtos WHERE (is_deleted = 0 OR is_deleted IS NULL) AND nome IS NOT NULL ORDER BY nome ASC LIMIT 30`
                );
                const list = [];
                for (let i = 0; i < (resProd?.rows?.length || 0); i++) {
                    list.push(resProd.rows.item(i).nome);
                }
                setProductList(list);
            } catch {
                setProductList([]);
            }
        };
        loadContext();
    }, [clientId, clientName]);

    const addProduct = () => {
        setProducts([...products, { id: Date.now().toString(), name: '', dosage: '' }]);
    };

    const removeProduct = (id) => {
        setProducts(products.filter((p) => p.id !== id));
    };

    const updateProduct = (id, field, value) => {
        setProducts(products.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
    };

    const handleSave = async (isDraft = false) => {
        if (!talhao.trim() || !cultura.trim() || products.length === 0) {
            Alert.alert('Atenção', 'Preencha Talhão, Cultura e adicione ao menos um produto.');
            return;
        }

        try {
            setSaving(true);
            let agronomistId = user?.id || null;
            if (!agronomistId) {
                const { data: sessionData } = await supabase.auth.getSession();
                agronomistId = sessionData?.session?.user?.id || null;
            }
            if (!agronomistId) throw new Error('Usuário não autenticado.');

            const result = await RecommendationService.createRecommendation({
                agronomist_id: agronomistId,
                client_id: clientId || 'unknown-client',
                farm_uuid: farmId || `farm_${clientId || 'local'}`,
                field_uuid: selectedFieldUuid || talhao.trim(),
                title: `Recomendação ${cultura.trim()} - ${talhao.trim()}`,
                description: instructions || '',
                application_type: 'PRESCRICAO',
                recipe_data: products,
                status: isDraft ? 'DRAFT' : 'PENDING',
            });

            if (!result?.success) {
                throw new Error(result?.error || 'Falha ao salvar recomendação offline.');
            }

            Alert.alert(
                'Sucesso',
                isDraft
                    ? 'Rascunho salvo localmente!'
                    : 'Recomendação salva e enfileirada para o produtor!',
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );

            if (!isDraft && clientId) {
                try {
                    const { data: clientProfile } = await supabase
                        .from('profiles')
                        .select('expo_push_token')
                        .eq('id', clientId)
                        .single();
                    if (clientProfile?.expo_push_token) {
                        await sendPushNotification(
                            clientProfile.expo_push_token,
                            'Nova Receita Recebida!',
                            `Nova recomendação para ${cultura.trim()} no ${talhao.trim()}.`
                        );
                    }
                } catch {
                    // Push é best-effort quando estiver online
                }
            }
        } catch (error) {
            Alert.alert('Erro', error?.message || 'Falha ao salvar a recomendação.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={22} color={AGRO_COLORS.textPrimary} />
                    </TouchableOpacity>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.headerTitle}>Nova Recomendação</Text>
                        <Text style={styles.headerSub}>{farm || clientName || 'Produtor'}</Text>
                    </View>
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.label}>Talhão / Área *</Text>
                    {fieldList.length > 0 ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                            {fieldList.map((f) => {
                                const active = selectedFieldUuid === f.uuid;
                                return (
                                    <TouchableOpacity
                                        key={f.uuid}
                                        style={[styles.chip, active && styles.chipActive]}
                                        onPress={() => {
                                            setSelectedFieldUuid(f.uuid);
                                            setTalhao(f.nome);
                                        }}
                                    >
                                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.nome}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    ) : null}
                    <TextInput
                        style={styles.input}
                        placeholder="Nome do talhão"
                        placeholderTextColor={AGRO_COLORS.textMuted}
                        value={talhao}
                        onChangeText={(t) => {
                            setTalhao(t);
                            setSelectedFieldUuid(null);
                        }}
                    />

                    <Text style={styles.label}>Cultura *</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: Morango, Tomate, Soja..."
                        placeholderTextColor={AGRO_COLORS.textMuted}
                        value={cultura}
                        onChangeText={setCultura}
                    />

                    <View style={styles.sectionHeader}>
                        <Text style={styles.label}>Produtos e Doses *</Text>
                        <TouchableOpacity onPress={addProduct} style={styles.addBtn}>
                            <Ionicons name="add-circle" size={18} color={AGRO_COLORS.primary} />
                            <Text style={styles.addBtnText}>Adicionar</Text>
                        </TouchableOpacity>
                    </View>

                    {products.map((prod) => (
                        <View key={prod.id} style={styles.productCard}>
                            <View style={styles.productTop}>
                                <MaterialCommunityIcons name="flask-outline" size={18} color={AGRO_COLORS.primary} />
                                <Text style={styles.productLabel}>Insumo</Text>
                                {products.length > 1 ? (
                                    <TouchableOpacity onPress={() => removeProduct(prod.id)}>
                                        <Ionicons name="trash-outline" size={18} color="#EF4444" />
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                            {productList.length > 0 ? (
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                                    {productList.slice(0, 12).map((pname) => (
                                        <TouchableOpacity
                                            key={pname}
                                            style={[styles.chipSmall, prod.name === pname && styles.chipActive]}
                                            onPress={() => updateProduct(prod.id, 'name', pname)}
                                        >
                                            <Text style={[styles.chipTextSmall, prod.name === pname && styles.chipTextActive]}>
                                                {pname}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            ) : null}
                            <TextInput
                                style={styles.input}
                                placeholder="Nome do produto"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                value={prod.name}
                                onChangeText={(t) => updateProduct(prod.id, 'name', t)}
                            />
                            <TextInput
                                style={[styles.input, { marginTop: 8 }]}
                                placeholder="Dose (ex: 1,5 L/ha)"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                value={prod.dosage}
                                onChangeText={(t) => updateProduct(prod.id, 'dosage', t)}
                            />
                        </View>
                    ))}

                    <Text style={styles.label}>Orientações Técnicas</Text>
                    <TextInput
                        style={[styles.input, styles.textArea]}
                        placeholder="Observações da visita, horário ideal, EPI..."
                        placeholderTextColor={AGRO_COLORS.textMuted}
                        value={instructions}
                        onChangeText={setInstructions}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                    />

                    <View style={styles.actions}>
                        <TouchableOpacity
                            style={[styles.btnSecondary, saving && { opacity: 0.6 }]}
                            onPress={() => handleSave(true)}
                            disabled={saving}
                        >
                            <Text style={styles.btnSecondaryText}>Salvar Rascunho</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.btnPrimary, saving && { opacity: 0.6 }]}
                            onPress={() => handleSave(false)}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="#FFF" size="small" />
                            ) : (
                                <Text style={styles.btnPrimaryText}>Enviar ao Produtor</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1, backgroundColor: AGRO_COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: Platform.OS === 'android' ? 40 : 14,
        paddingBottom: 14,
        backgroundColor: AGRO_COLORS.surface,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    headerSub: { fontSize: 12, color: AGRO_COLORS.textSecondary, fontWeight: '600' },
    content: { padding: 18, paddingBottom: 48 },
    label: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.textSecondary,
        textTransform: 'uppercase',
        marginTop: 14,
        marginBottom: 8,
    },
    input: {
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: AGRO_COLORS.textPrimary,
        fontSize: 15,
    },
    textArea: { minHeight: 100 },
    chipRow: { marginBottom: 8 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        backgroundColor: AGRO_COLORS.surface,
        marginRight: 8,
    },
    chipSmall: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        marginRight: 6,
    },
    chipActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    chipTextSmall: { fontSize: 11, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    chipTextActive: { color: '#FFF' },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 },
    addBtnText: { fontSize: 13, fontWeight: '800', color: AGRO_COLORS.primary },
    productCard: {
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        borderRadius: 14,
        padding: 12,
        marginBottom: 10,
    },
    productTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    productLabel: { flex: 1, fontSize: 13, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    actions: { flexDirection: 'row', gap: 10, marginTop: 22 },
    btnSecondary: {
        flex: 1,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.primary,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    btnSecondaryText: { color: AGRO_COLORS.primary, fontSize: 14, fontWeight: '800' },
    btnPrimary: {
        flex: 1.3,
        backgroundColor: AGRO_COLORS.primary,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    btnPrimaryText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
});
