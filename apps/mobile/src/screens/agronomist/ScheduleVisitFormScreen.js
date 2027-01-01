import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, ScrollView, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { TechnicalVisitService } from '../../services/TechnicalVisitService';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { useAuth } from '../../context/AuthContext';
import { useAgroColors } from '../../design-system';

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
                        'SELECT client_id, name, farm FROM agronomist_clients_cache WHERE agronomist_id = ? ORDER BY name ASC',
                        [user.id]
                    );
                    for (let i = 0; i < (res?.rows?.length || 0); i++) {
                        const r = res.rows.item(i);
                        list.push({ id: r.client_id, name: r.name || 'Produtor', farm: r.farm || 'Propriedade' });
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
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#15803D', '#166534']} style={styles.header}>
                <View style={styles.headerRow}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#FFF" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Agendar Visita</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionTitle}>Produtor / Fazenda</Text>
                {clients.length > 0 && !params.clientId ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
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

                <View style={styles.infoCard}>
                    <Ionicons name="person-circle" size={40} color={AGRO_COLORS.primary} />
                    <View style={styles.infoTexts}>
                        <Text style={styles.infoLabel}>Produtor Selecionado</Text>
                        <Text style={styles.infoValue}>
                            {selectedClient?.name || 'Selecione um produtor vinculado'}
                        </Text>
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Data e Hora</Text>
                <View style={styles.row}>
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Data (DD/MM/AAAA)</Text>
                        <View style={styles.inputWrap}>
                            <Ionicons name="calendar-outline" size={20} color={AGRO_COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Ex: 25/05/2027"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                value={date}
                                onChangeText={setDate}
                                keyboardType="numbers-and-punctuation"
                            />
                        </View>
                    </View>
                    <View style={{ width: 15 }} />
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Horário</Text>
                        <View style={styles.inputWrap}>
                            <Ionicons name="time-outline" size={20} color={AGRO_COLORS.textMuted} style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Ex: 14:30"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                value={time}
                                onChangeText={setTime}
                                keyboardType="numbers-and-punctuation"
                            />
                        </View>
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Pauta / Observações</Text>
                <TextInput
                    style={styles.textArea}
                    placeholder="Ex: Vistoria de floração, checar armadilhas..."
                    placeholderTextColor={AGRO_COLORS.textMuted}
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                />

                <TouchableOpacity
                    style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                    onPress={handleSave}
                    disabled={saving}
                >
                    <Ionicons name="checkmark-circle-outline" size={22} color="#FFF" />
                    <Text style={styles.saveBtnText}>{saving ? 'Agendando...' : 'Confirmar Visita'}</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1, backgroundColor: AGRO_COLORS.bg },
    header: { paddingTop: Platform.OS === 'android' ? 42 : 18, paddingBottom: 18, paddingHorizontal: 18 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '800', color: '#FFF' },
    content: { padding: 20, paddingBottom: 48 },
    sectionTitle: { fontSize: 13, fontWeight: '800', color: AGRO_COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 18, marginBottom: 10 },
    chipRow: { marginBottom: 12 },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: AGRO_COLORS.border, backgroundColor: AGRO_COLORS.surface, marginRight: 8 },
    chipActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    chipText: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    chipTextActive: { color: '#FFFFFF' },
    infoCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: AGRO_COLORS.surface, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: AGRO_COLORS.border, gap: 12 },
    infoTexts: { flex: 1 },
    infoLabel: { fontSize: 11, fontWeight: '700', color: AGRO_COLORS.textMuted, textTransform: 'uppercase' },
    infoValue: { fontSize: 15, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 2 },
    row: { flexDirection: 'row' },
    inputGroup: { flex: 1 },
    label: { fontSize: 12, fontWeight: '700', color: AGRO_COLORS.textSecondary, marginBottom: 6 },
    inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: AGRO_COLORS.surface, borderWidth: 1, borderColor: AGRO_COLORS.border, borderRadius: 12, paddingHorizontal: 12 },
    inputIcon: { marginRight: 8 },
    input: { flex: 1, height: 46, color: AGRO_COLORS.textPrimary, fontSize: 15 },
    textArea: { backgroundColor: AGRO_COLORS.surface, borderWidth: 1, borderColor: AGRO_COLORS.border, borderRadius: 14, padding: 14, minHeight: 110, color: AGRO_COLORS.textPrimary, fontSize: 15 },
    saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: AGRO_COLORS.primary, borderRadius: 14, paddingVertical: 15, marginTop: 24, gap: 8 },
    saveBtnText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
