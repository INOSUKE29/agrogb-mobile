import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import { getSupabase } from '../services/supabase';
import { useTheme } from '../theme/ThemeContext';
import { v4 as uuidv4 } from 'uuid';
import SearchableSelect from '../components/common/SearchableSelect';

export default function BibliotecaFormScreen({ navigation }) {
    const { theme } = useTheme();
    const [loading, setLoading] = useState(false);
    
    const [formData, setFormData] = useState({
        nome: '',
        tipo: 'Defensivo',
        fabricante: '',
        dose_padrao: '',
        principio_ativo: ''
    });

    const THEME = {
        bg: theme?.colors?.bg ?? '#0B121E',
        card: theme?.colors?.card ?? '#152235',
        text: theme?.colors?.text ?? '#F3F4F6',
        textSub: theme?.colors?.textMuted ?? '#9CA3AF',
        primary: theme?.colors?.primary ?? '#10B981',
        border: theme?.colors?.border ?? 'rgba(255,255,255,0.05)',
        warning: theme?.colors?.warning ?? '#F59E0B'
    };

    const handleSave = async () => {
        const cleanNome = formData.nome.trim().toUpperCase();
        if (!cleanNome) {
            Alert.alert('Erro', 'O nome do produto é obrigatório.');
            return;
        }

        try {
            setLoading(true);

            // 1. Checagem anti-duplicidade local e global (Supabase)
            const localDup = await executeQuery(
                `SELECT nome FROM v2_produtos WHERE UPPER(TRIM(nome)) = ? AND (is_deleted = 0 OR is_deleted IS NULL) LIMIT 1`,
                [cleanNome]
            );
            if (localDup?.rows?.length > 0) {
                Alert.alert('Produto já cadastrado', `"${localDup.rows.item(0).nome}" já consta na biblioteca. Evite itens repetidos.`);
                return;
            }

            const supabase = getSupabase();
            if (supabase) {
                try {
                    const { data: kbDup } = await supabase
                        .from('kb_products')
                        .select('name')
                        .ilike('name', cleanNome)
                        .limit(1);
                    if (kbDup && kbDup.length > 0) {
                        Alert.alert('Produto já existe na Biblioteca Global', `"${kbDup[0].name}" já está aprovado e disponível para todos.`);
                        return;
                    }
                } catch {
                    // Offline — segue com validação local
                }
            }

            const uuid = uuidv4();
            const now = new Date().toISOString();
            const cleanCategoria = formData.tipo.trim().toUpperCase();
            const cleanFabricante = formData.fabricante.trim().toUpperCase();
            const cleanPrincipio = formData.principio_ativo.trim().toUpperCase();

            // 2. Tenta enviar imediatamente para a fila de aprovação do Admin no Supabase
            let syncedOnline = false;
            if (supabase) {
                try {
                    const { error: supaErr } = await supabase.from('v2_produtos').insert([{
                        id: uuid,
                        nome: cleanNome,
                        categoria: cleanCategoria,
                        fabricante: cleanFabricante,
                        dose_padrao: formData.dose_padrao.trim(),
                        principio_ativo: cleanPrincipio,
                        status_aprovacao: 'PENDENTE_GLOBAL',
                        is_global: false,
                    }]);
                    if (!supaErr) syncedOnline = true;
                } catch {
                    syncedOnline = false;
                }
            }

            // 3. Persistência Offline-First no SQLite local
            await executeQuery(
                `INSERT INTO v2_produtos (
                    id, nome, categoria, fabricante, dose_padrao, principio_ativo,
                    status_curadoria, created_at, sync_status, is_deleted
                ) VALUES (?, ?, ?, ?, ?, ?, 'PENDENTE_GLOBAL', ?, ?, 0)`,
                [
                    uuid,
                    cleanNome,
                    cleanCategoria,
                    cleanFabricante,
                    formData.dose_padrao.trim(),
                    cleanPrincipio,
                    now,
                    syncedOnline ? 'synced' : 'pending',
                ]
            );

            // 4. Se estava offline, enfileira no sync_outbox para enviar assim que voltar a internet
            if (!syncedOnline) {
                const payload = JSON.stringify({
                    id: uuid,
                    nome: cleanNome,
                    categoria: cleanCategoria,
                    fabricante: cleanFabricante,
                    dose_padrao: formData.dose_padrao.trim(),
                    principio_ativo: cleanPrincipio,
                    status_aprovacao: 'PENDENTE_GLOBAL',
                    is_global: false,
                });

                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                    [uuidv4(), 'v2_produtos', uuid, 'INSERT', payload, now]
                );
            }

            Alert.alert(
                'Enviado para Aprovação',
                syncedOnline
                    ? 'Produto enviado ao Administrador para aprovação na Biblioteca Global.'
                    : 'Produto salvo localmente e entrará na fila de aprovação assim que houver internet.',
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
        } catch (error) {
            console.error('Erro ao salvar produto local:', error);
            Alert.alert('Erro', 'Não foi possível salvar o produto.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={[styles.container, { backgroundColor: THEME.bg }]}>
                
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color={THEME.text} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: THEME.text }]}>Sugerir Produto</Text>
                    <View style={{ width: 24 }} />
                </View>

                <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                    
                    <View style={styles.alertBox}>
                        <Ionicons name="information-circle" size={20} color={THEME.warning} />
                        <Text style={[styles.alertText, { color: THEME.warning }]}>
                            Este produto ficará disponível no seu app imediatamente para uso em prescrições, mas aparecerá como "Em Validação" até que um Administrador o aprove na base global.
                        </Text>
                    </View>

                    <Text style={[styles.label, { color: THEME.text }]}>Tipo de Insumo</Text>
                    <View style={{ marginBottom: 15 }}>
                        <SearchableSelect 
                            label=""
                            value={formData.tipo}
                            options={[
                                { uuid: 'Defensivo', nome: 'Defensivo' },
                                { uuid: 'Fertilizante', nome: 'Fertilizante' },
                                { uuid: 'Semente', nome: 'Semente' },
                                { uuid: 'Outros', nome: 'Outros' }
                            ]}
                            onSelect={(val) => setFormData({ ...formData, tipo: val })}
                            icon="flask-outline"
                            allowCustom={false}
                        />
                    </View>

                    <Text style={[styles.label, { color: THEME.text }]}>Nome do Produto *</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: Roundup Original"
                        placeholderTextColor="#64748B"
                        value={formData.nome}
                        onChangeText={(text) => setFormData({ ...formData, nome: text })}
                    />

                    <Text style={[styles.label, { color: THEME.text }]}>Fabricante</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: Monsanto / Bayer"
                        placeholderTextColor="#64748B"
                        value={formData.fabricante}
                        onChangeText={(text) => setFormData({ ...formData, fabricante: text })}
                    />

                    <Text style={[styles.label, { color: THEME.text }]}>Princípio Ativo</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: Glifosato"
                        placeholderTextColor="#64748B"
                        value={formData.principio_ativo}
                        onChangeText={(text) => setFormData({ ...formData, principio_ativo: text })}
                    />

                    <Text style={[styles.label, { color: THEME.text }]}>Dose Padrão Sugerida</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Ex: 2 L/ha"
                        placeholderTextColor="#64748B"
                        value={formData.dose_padrao}
                        onChangeText={(text) => setFormData({ ...formData, dose_padrao: text })}
                    />

                </ScrollView>

                <View style={[styles.footer, { backgroundColor: THEME.bg, borderTopColor: THEME.border }]}>
                    <TouchableOpacity 
                        style={[styles.saveBtn, { backgroundColor: THEME.primary, opacity: loading ? 0.7 : 1 }]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        <Text style={styles.saveBtnText}>{loading ? 'Salvando...' : 'Salvar e Validar'}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 15 },
    backBtn: { padding: 5 },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    content: { flex: 1, padding: 20 },
    alertBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(245, 158, 11, 0.1)', padding: 15, borderRadius: 10, marginBottom: 25, borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.2)' },
    alertText: { flex: 1, fontSize: 12, marginLeft: 10, lineHeight: 18 },
    label: { fontSize: 13, fontWeight: 'bold', marginBottom: 8, marginTop: 15 },
    input: { borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', color: '#0F172A', borderRadius: 12, paddingHorizontal: 15, minHeight: 50, fontSize: 16 },
    pickerContainer: { borderWidth: 1, borderRadius: 10, height: 50, justifyContent: 'center' },
    footer: { padding: 20, borderTopWidth: 1 },
    saveBtn: { height: 55, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' }
});
