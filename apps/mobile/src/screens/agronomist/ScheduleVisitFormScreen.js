import React, { useState, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TechnicalVisitService } from '../../services/TechnicalVisitService';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { useAuth } from '../../context/AuthContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

export default function ScheduleVisitFormScreen({ route, navigation }) {
    const { user } = useAuth();
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const params = route?.params || {};

    const [clients, setClients] = useState([]);
    const [selectedClient, setSelectedClient] = useState(
        params.clientId
            ? { id: params.clientId, name: params.clientName || 'Produtor', farm: params.farmName || 'Propriedade' }
            : null
    );
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (params.clientId || !user?.id) return;
        const loadLinkedClients = async () => {
            const list = [];
            try {
                if (supabase) {
                    const { data } = await supabase
                        .from('agronomist_client_links')
                        .select('client_id, status')
                        .eq('agronomist_id', user.id);
                    const ids = (data || [])
                        .filter((r) => String(r?.status || '').toUpperCase() === 'ACTIVE' && r?.client_id)
                        .map((r) => r.client_id);
                    if (ids.length > 0) {
                        const { data: profs } = await supabase
                            .from('profiles')
                            .select('id, nome_completo, full_name, propriedade_nome')
                            .in('id', ids);
                        (profs || []).forEach((p) => {
                            list.push({
                                id: p.id,
                                name: p.nome_completo || p.full_name || 'Produtor',
                                farm: p.propriedade_nome || 'Propriedade',
                            });
                        });
                    }
                }
            } catch {
                // Fallback local abaixo
            }
            if (list.length === 0) {
                try {
                    const res = await executeQuery(
                        'SELECT client_id, name, farm_name FROM agronomist_clients_cache WHERE agronomist_id = ? ORDER BY name ASC',
                        [user.id]
                    );
                    for (let i = 0; i < (res?.rows?.length || 0); i++) {
                        const r = res.rows.item(i);
                        list.push({ id: r.client_id, name: r.name || 'Produtor', farm: r.farm_name || 'Propriedade' });
                    }
                } catch {
                    // Sem cache local
                }
            }
            setClients(list);
            if (list.length === 1) setSelectedClient(list[0]);
        };
        loadLinkedClients();
    }, [params.clientId, user?.id]);

    const handleSave = async () => {
        if (!date.trim() || !time.trim()) {
            Alert.alert('Atenção', 'Por favor, preencha a data e o horário da visita.');
            return;
        }

        try {
            setSaving(true);
            await TechnicalVisitService.scheduleVisit({
                agronomist_id: user?.id || null,
                client_id: selectedClient?.id || params.clientId || null,
                client_name: selectedClient?.name || params.clientName || 'Produtor',
                farm_name: selectedClient?.farm || params.farmName || 'Propriedade',
                visit_date: date.trim(),
                visit_time: time.trim(),
                notes: notes.trim(),
            });
            Alert.alert('Sucesso', 'Visita agendada localmente e enfileirada para sincronização!', [
                { text: 'OK', onPress: () => navigation.navigate('Visitas') },
            ]);
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Não foi possível agendar a visita.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <BaseInternalScreen
            title="Agendar Visita"
            subtitle="Nova vistoria técnica em campo"
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>PRODUTOR / FAZENDA</Text>
                {clients.length > 0 && !params.clientId ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {clients.map((cli) => {
                            const active = selectedClient?.id === cli.id;
                            return (
                                <TouchableOpacity
                                    key={cli.id}
                                    style={[styles.chip, active && styles.chipActive]}
                                    onPress={() => setSelectedClient(cli)}
                                >
                                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                        {cli.name}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                ) : null}

                <View style={styles.selectedBox}>
                    <Ionicons name="person-circle-outline" size={34} color={AGRO_COLORS.primary} />
                    <View style={styles.selectedTexts}>
                        <Text style={styles.selectedTitle}>
                            {selectedClient?.name || 'Selecione um produtor vinculado'}
                        </Text>
                        <Text style={styles.selectedSub}>
                            {selectedClient?.farm || 'Propriedade não selecionada'}
                        </Text>
                    </View>
                </View>
            </AgroCard>

            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>DATA E HORÁRIO *</Text>
                <View style={styles.row}>
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Data (DD/MM/AAAA)</Text>
                        <View style={styles.inputWrap}>
                            <Ionicons name="calendar-outline" size={18} color={AGRO_COLORS.inputPlaceholder} />
                            <TextInput
                                style={styles.input}
                                placeholder="Ex: 25/05/2027"
                                placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                                value={date}
                                onChangeText={setDate}
                                keyboardType="numbers-and-punctuation"
                            />
                        </View>
                    </View>
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Horário</Text>
                        <View style={styles.inputWrap}>
                            <Ionicons name="time-outline" size={18} color={AGRO_COLORS.inputPlaceholder} />
                            <TextInput
                                style={styles.input}
                                placeholder="Ex: 14:30"
                                placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                                value={time}
                                onChangeText={setTime}
                                keyboardType="numbers-and-punctuation"
                            />
                        </View>
                    </View>
                </View>

                <Text style={[styles.eyebrow, { marginTop: 10 }]}>PAUTA / OBSERVAÇÕES</Text>
                <TextInput
                    style={styles.textArea}
                    placeholder="Ex: Vistoria de floração, checar armadilhas..."
                    placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                />
            </AgroCard>

            <AgroButton
                title="Confirmar Visita"
                icon="checkmark-circle-outline"
                onPress={handleSave}
                loading={saving}
            />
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
        },
        chipRow: { gap: 8, paddingVertical: 2 },
        chip: {
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: AGRO_RADIUS.pill,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceMuted || colors.background,
        },
        chipActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        chipText: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
        chipTextActive: { color: colors.textOnPrimary || '#FFFFFF' },
        selectedBox: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
            borderRadius: 14,
            padding: 12,
        },
        selectedTexts: { flex: 1 },
        selectedTitle: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
        selectedSub: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginTop: 1 },
        row: { flexDirection: 'row', gap: 10 },
        inputGroup: { flex: 1, gap: 6 },
        label: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
        inputWrap: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.inputBg || '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderInput || colors.border,
            borderRadius: AGRO_RADIUS.input,
            paddingHorizontal: 12,
            minHeight: 48,
        },
        input: { flex: 1, fontSize: 15, color: colors.inputText || '#0F172A' },
        textArea: {
            backgroundColor: colors.inputBg || '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderInput || colors.border,
            borderRadius: AGRO_RADIUS.input,
            padding: 14,
            minHeight: 108,
            color: colors.inputText || '#0F172A',
            fontSize: 15,
        },
    });
