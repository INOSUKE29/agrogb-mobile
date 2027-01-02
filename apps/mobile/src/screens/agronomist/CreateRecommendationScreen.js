import React, { useState, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    ScrollView,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { RecommendationService } from '../../services/RecommendationService';
import { useAuth } from '../../context/AuthContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroAddButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

const APP_METHODS = [
    { key: 'GOTEJO', label: 'Gotejo', icon: 'water-outline' },
    { key: 'FOLIAR', label: 'Foliar', icon: 'leaf-outline' },
    { key: 'SOLO', label: 'Solo', icon: 'layers-outline' },
];

const DOSE_UNITS = ['kg', 'g', 'L', 'mL', 'mg'];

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
    const [applicationType, setApplicationType] = useState('GOTEJO');
    const [instructions, setInstructions] = useState(draftNote || '');
    const [products, setProducts] = useState([
        { id: Date.now().toString(), name: '', dosage: '', unit: 'L' },
    ]);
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
        setProducts([
            ...products,
            { id: `${Date.now()}-${products.length}`, name: '', dosage: '', unit: 'L' },
        ]);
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

            const normalizedProducts = products.map((p) => ({
                id: p.id,
                name: p.name.trim(),
                product: p.name.trim(),
                dosage: p.dosage.trim(),
                unit: p.unit || '',
            }));

            const result = await RecommendationService.createRecommendation({
                agronomist_id: agronomistId,
                client_id: clientId || 'unknown-client',
                farm_uuid: farmId || `farm_${clientId || 'local'}`,
                field_uuid: selectedFieldUuid || talhao.trim(),
                title: `Recomendação ${cultura.trim()} - ${talhao.trim()}`,
                description: instructions || '',
                application_type: applicationType || 'PRESCRICAO',
                recipe_data: normalizedProducts,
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
        } catch (error) {
            Alert.alert('Erro', error?.message || 'Falha ao salvar a recomendação.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <BaseInternalScreen
            title="Nova Prescrição"
            subtitle="Receituário agronômico e adubação"
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable
        >
            {/* CARD 1: DESTINATÁRIO, TALHÃO E MÉTODO (STITCH) */}
            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>PRODUTOR DESTINATÁRIO *</Text>
                <View style={styles.readonlyBox}>
                    <Ionicons name="person-outline" size={18} color={AGRO_COLORS.primary} />
                    <Text style={styles.readonlyText} numberOfLines={1}>
                        {farm || clientName || 'Produtor vinculado'}
                    </Text>
                </View>

                <Text style={styles.eyebrow}>TALHÃO / ÁREA *</Text>
                {fieldList.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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
                                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                        {f.nome}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                ) : null}
                <TextInput
                    style={styles.input}
                    placeholder="Nome do talhão"
                    placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                    value={talhao}
                    onChangeText={(t) => {
                        setTalhao(t);
                        setSelectedFieldUuid(null);
                    }}
                />

                <Text style={styles.eyebrow}>CULTURA *</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Ex: Morango, Tomate, Soja..."
                    placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                    value={cultura}
                    onChangeText={setCultura}
                />

                <Text style={styles.eyebrow}>MÉTODO DE APLICAÇÃO *</Text>
                <View style={styles.methodRow}>
                    {APP_METHODS.map((m) => {
                        const active = applicationType === m.key;
                        return (
                            <TouchableOpacity
                                key={m.key}
                                style={[styles.methodBtn, active && styles.methodBtnActive]}
                                onPress={() => setApplicationType(m.key)}
                            >
                                <Ionicons
                                    name={m.icon}
                                    size={17}
                                    color={active ? (AGRO_COLORS.textOnPrimary || '#FFFFFF') : AGRO_COLORS.textSecondary}
                                />
                                <Text style={[styles.methodText, active && styles.methodTextActive]}>
                                    {m.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </AgroCard>

            {/* CARD 2: INSUMOS E DOSES (STITCH) */}
            {products.map((prod, idx) => (
                <AgroCard key={prod.id} style={styles.card}>
                    <View style={styles.insumoHeader}>
                        <Text style={styles.eyebrow}>INSUMO #{idx + 1}</Text>
                        <View style={styles.insumoActions}>
                            {idx === 0 ? (
                                <AgroAddButton
                                    title="Adicionar insumo"
                                    onPress={addProduct}
                                    style={styles.inlineAddBtn}
                                />
                            ) : (
                                <TouchableOpacity
                                    onPress={() => removeProduct(prod.id)}
                                    style={styles.removeBtn}
                                    accessibilityLabel="Remover insumo"
                                >
                                    <Ionicons name="trash-outline" size={18} color={AGRO_COLORS.danger} />
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>

                    <Text style={styles.label}>Produto recomendado *</Text>
                    {productList.length > 0 ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                            {productList.slice(0, 12).map((pname) => {
                                const active = prod.name === pname;
                                return (
                                    <TouchableOpacity
                                        key={pname}
                                        style={[styles.chipSmall, active && styles.chipActive]}
                                        onPress={() => updateProduct(prod.id, 'name', pname)}
                                    >
                                        <Text style={[styles.chipTextSmall, active && styles.chipTextActive]}>
                                            {pname}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    ) : null}
                    <TextInput
                        style={styles.input}
                        placeholder="Nome do produto"
                        placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                        value={prod.name}
                        onChangeText={(t) => updateProduct(prod.id, 'name', t)}
                    />

                    <Text style={styles.label}>Dose e unidade *</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: 1,5 ou 10"
                        placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                        value={prod.dosage}
                        onChangeText={(t) => updateProduct(prod.id, 'dosage', t)}
                    />
                    <View style={styles.unitRow}>
                        {DOSE_UNITS.map((u) => {
                            const active = prod.unit === u;
                            return (
                                <TouchableOpacity
                                    key={u}
                                    style={[styles.unitPill, active && styles.unitPillActive]}
                                    onPress={() => updateProduct(prod.id, 'unit', u)}
                                >
                                    <Text style={[styles.unitText, active && styles.unitTextActive]}>
                                        {u}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </AgroCard>
            ))}

            {/* CARD 3: ORIENTAÇÕES E ENVIO */}
            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>ORIENTAÇÕES TÉCNICAS</Text>
                <TextInput
                    style={[styles.input, styles.textArea]}
                    placeholder="Observações da visita, horário ideal, intervalo, EPI..."
                    placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                    value={instructions}
                    onChangeText={setInstructions}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                />
            </AgroCard>

            <View style={styles.actions}>
                <AgroButton
                    title="Salvar Rascunho"
                    variant="ghost"
                    onPress={() => handleSave(true)}
                    disabled={saving}
                    style={styles.actionHalf}
                />
                <AgroButton
                    title="Enviar ao Produtor"
                    icon="send-outline"
                    onPress={() => handleSave(false)}
                    loading={saving}
                    style={styles.actionWide}
                />
            </View>
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        card: { gap: 10 },
        eyebrow: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.7,
            marginTop: 4,
        },
        label: {
            fontSize: 13,
            fontWeight: '700',
            color: colors.textSecondary,
        },
        readonlyBox: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
            borderRadius: AGRO_RADIUS.input,
            paddingHorizontal: 14,
            minHeight: 48,
        },
        readonlyText: {
            flex: 1,
            fontSize: 15,
            fontWeight: '700',
            color: colors.textPrimary,
        },
        input: {
            backgroundColor: colors.inputBg || '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderInput || colors.border,
            borderRadius: AGRO_RADIUS.input,
            paddingHorizontal: 14,
            paddingVertical: 12,
            minHeight: 48,
            color: colors.inputText || '#0F172A',
            fontSize: 15,
        },
        textArea: { minHeight: 100 },
        chipRow: { gap: 8, paddingVertical: 2 },
        chip: {
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: AGRO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted || colors.background,
        },
        chipSmall: {
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: AGRO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted || colors.background,
        },
        chipActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        chipText: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
        chipTextSmall: { fontSize: 11, fontWeight: '700', color: colors.textPrimary },
        chipTextActive: { color: colors.textOnPrimary || '#FFFFFF' },
        methodRow: {
            flexDirection: 'row',
            gap: 8,
        },
        methodBtn: {
            flex: 1,
            minHeight: 46,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted || colors.background,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
        },
        methodBtnActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        methodText: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
        methodTextActive: { color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        insumoHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
        },
        insumoActions: { flexDirection: 'row', alignItems: 'center' },
        inlineAddBtn: {
            minHeight: 36,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderRadius: 999,
        },
        removeBtn: {
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: colors.dangerBg,
            alignItems: 'center',
            justifyContent: 'center',
        },
        unitRow: { flexDirection: 'row', gap: 8 },
        unitPill: {
            flex: 1,
            minHeight: 40,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted || colors.background,
            alignItems: 'center',
            justifyContent: 'center',
        },
        unitPillActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        unitText: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
        unitTextActive: { color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
        actionHalf: { flex: 1 },
        actionWide: { flex: 1.2 },
    });
