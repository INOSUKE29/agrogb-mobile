/**
 * @deprecated Tela legada/não montada em App.js (mantida apenas para compatibilidade de testes legados).
 * O fluxo ativo de criação de recomendação é `src/screens/agronomist/CreateRecommendationScreen.js`
 * (que não lê a tabela legada `cadastro`).
 */
import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, TextInput, Alert, Share, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../context/AuthContext';
import { AgronomistService } from '../services/AgronomistService';
import { RecommendationService } from '../services/RecommendationService';
import { executeQuery } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const COMMON_PRODUCTS = [
    'NITRATO DE CÁLCIO', 'MAP (FOSFATO MONOAMÔNICO)', 'SULFATO DE MAGNÉSIO',
    'CLORETO DE POTÁSSIO', 'URÉIA', 'ÁCIDO FOSFÓRICO', 'BORO (SULFATO DE BORO)',
    'SULFATO DE ZINCO', 'NITRATO DE POTÁSSIO', 'QUELATO DE FERRO',
];

export default function CreateRecommendationScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { user } = useAuth();

    const [clients, setClients] = useState([]);
    const [plantings, setPlantings] = useState([]);

    const [selectedClient, setSelectedClient] = useState(null);
    const [selectedPlanting, setSelectedPlanting] = useState(null);
    const [globalProducts, setGlobalProducts] = useState(COMMON_PRODUCTS);
    const [focusedRowId, setFocusedRowId] = useState(null);
    const [activeTab, setActiveTab] = useState('GOTEJO');
    const [recipeRows, setRecipeRows] = useState([
        { id: '1', product: '', dosage: '', unit: 'KG', baseQty: '100', baseUnit: 'LT' },
    ]);
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [showClientModal, setShowClientModal] = useState(false);
    const [showPlantingModal, setShowPlantingModal] = useState(false);

    useEffect(() => {
        loadClients();
        loadProducts();
    }, []);

    const loadProducts = async () => {
        try {
            const res = await executeQuery('SELECT nome FROM v2_produtos WHERE is_deleted = 0 ORDER BY nome ASC');
            const dbProducts = [];
            for (let i = 0; i < res.rows.length; i++) {
                if (res.rows.item(i).nome) dbProducts.push(res.rows.item(i).nome.toUpperCase());
            }
            setGlobalProducts(Array.from(new Set([...COMMON_PRODUCTS, ...dbProducts])));
        } catch (e) {
            console.log('Erro ao carregar produtos:', e);
        }
    };

    const loadClients = async () => {
        try {
            const activeLinks = await AgronomistService.getActiveLinks(user?.id || user?.uuid, 'AGRONOMO');
            setClients(activeLinks);
        } catch (e) {
            console.log(e);
        }
    };

    const handleSelectClient = async (client) => {
        setSelectedClient(client);
        setSelectedPlanting(null);
        setShowClientModal(false);

        try {
            const res = await executeQuery('SELECT * FROM plantio WHERE is_deleted = 0 ORDER BY data DESC');
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) {
                rows.push(res.rows.item(i));
            }
            setPlantings(rows);
        } catch (e) {
            console.log(e);
        }
    };

    const handleAddRow = () => {
        const newId = (recipeRows.length + 1).toString();
        setRecipeRows([...recipeRows, { id: newId, product: '', dosage: '', unit: 'KG', baseQty: '100', baseUnit: 'LT' }]);
    };

    const handleRemoveRow = (id) => {
        if (recipeRows.length === 1) return;
        setRecipeRows(recipeRows.filter((r) => r.id !== id));
    };

    const handleRowChange = (id, field, value) => {
        setRecipeRows(recipeRows.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    };

    const generatePDF = async (recipeData) => {
        try {
            const htmlContent = `
                <html>
                <head>
                    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no" />
                    <style>
                        body { font-family: 'Helvetica', sans-serif; padding: 20px; color: #333; }
                        .header { text-align: center; border-bottom: 2px solid #15803D; padding-bottom: 10px; margin-bottom: 20px; }
                        .title { color: #064E3B; font-size: 24px; font-weight: bold; margin: 0; }
                        .subtitle { color: #666; font-size: 14px; margin-top: 5px; }
                        .info-section { display: flex; justify-content: space-between; margin-bottom: 20px; background: #F3F4F6; padding: 15px; border-radius: 8px; }
                        .info-block p { margin: 5px 0; font-size: 14px; }
                        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                        th { background-color: #15803D; color: white; text-align: left; padding: 12px; font-size: 14px; }
                        td { padding: 12px; border-bottom: 1px solid #E5E7EB; font-size: 14px; }
                        tr:nth-child(even) { background-color: #F9FAFB; }
                        .notes { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 15px; font-size: 14px; margin-bottom: 40px; }
                        .footer { margin-top: 50px; text-align: center; }
                        .signature-line { width: 250px; border-top: 1px solid #333; margin: 0 auto 10px auto; }
                        .footer-text { font-size: 12px; color: #666; }
                        .watermark { font-size: 10px; color: #9CA3AF; margin-top: 20px; }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <h1 class="title">RECEITUÁRIO AGRONÔMICO</h1>
                        <p class="subtitle">Prescrição Técnica Oficial</p>
                    </div>
                    <div class="info-section">
                        <div class="info-block">
                            <p><strong>Produtor:</strong> ${selectedClient.client_name}</p>
                            <p><strong>Talhão/Cultura:</strong> ${selectedPlanting ? selectedPlanting.cultura + ' (' + selectedPlanting.tipo_plantio + ')' : 'Não informado'}</p>
                            <p><strong>Data de Emissão:</strong> ${new Date().toLocaleDateString('pt-BR')}</p>
                        </div>
                        <div class="info-block">
                            <p><strong>Resp. Técnico:</strong> ${user?.nome_completo || user?.nome || user?.name || 'Engenheiro Agrônomo'}</p>
                            <p><strong>Método de Aplicação:</strong> Via ${activeTab}</p>
                        </div>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th>Item</th>
                                <th>Produto (Insumo)</th>
                                <th>Dose Recomendada</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${recipeData.map((r, index) => `
                                <tr>
                                    <td>#${index + 1}</td>
                                    <td><strong>${r.product}</strong></td>
                                    <td>${r.dosage} ${r.unit} <span style="color:#666; font-size:12px;">/ ${r.baseQty} ${r.baseUnit}</span></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <div class="notes">
                        <strong>Observações Técnicas:</strong><br/>
                        ${notes.trim() ? notes.replace(/\n/g, '<br/>') : 'Nenhuma observação adicional.'}
                    </div>
                    <div class="footer">
                        <div class="signature-line"></div>
                        <p class="footer-text"><strong>${user?.nome_completo || user?.nome || user?.name || 'Engenheiro Agrônomo'}</strong></p>
                        <p class="footer-text">Assinatura do Responsável</p>
                        <p class="watermark">Gerado digitalmente pelo sistema AgroGB</p>
                    </div>
                </body>
                </html>
            `;

            const { uri } = await Print.printToFileAsync({ html: htmlContent });
            await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf', dialogTitle: 'Compartilhar Receituário PDF' });
        } catch (error) {
            console.error('Erro ao gerar PDF:', error);
            Alert.alert('Erro', 'Não foi possível gerar o PDF.');
        }
    };

    const handlePublish = async () => {
        if (!selectedClient) {
            return Alert.alert('Atenção', 'Selecione o cliente produtor.');
        }

        const invalidRow = recipeRows.find((r) => !r.product.trim() || !r.dosage.trim());
        if (invalidRow) {
            return Alert.alert('Atenção', 'Preencha o nome do produto e a dosagem em todas as linhas da receita.');
        }

        setSubmitting(true);
        try {
            const recipeData = recipeRows.map((r) => ({
                product: r.product.toUpperCase().trim(),
                dosage: parseFloat(r.dosage) || 0,
                unit: r.unit,
                baseQty: parseFloat(r.baseQty) || 100,
                baseUnit: r.baseUnit,
            }));

            const payload = {
                agronomist_id: user?.id || user?.uuid,
                client_id: selectedClient.client_id,
                planting_id: selectedPlanting ? selectedPlanting.uuid : null,
                recipe_type: activeTab,
                recipe_data: recipeData,
                notes: notes.trim(),
                status: 'PENDING',
            };

            const res = await RecommendationService.createRecommendation(payload);
            if (res.success) {
                const recipeText = recipeData.map((r) => `🔹 ${r.product} - ${r.dosage}${r.unit} p/ cada ${r.baseQty}${r.baseUnit}`).join('\n');
                const shareMessage = `🌱 *Prescrição Agronômica - AgroGB*\n*Cliente:* ${selectedClient.client_name}\n\n💧 *Método:* Via ${activeTab}\n\n*Produtos e Dosagens:*\n${recipeText}\n\n*Recomendação:* ${notes.trim() || 'Nenhuma'}\n\n📱 Gerado com AgroGB - Gestão Inteligente`;

                Alert.alert('Emitido!', 'Prescrição técnica salva com sucesso.', [
                    {
                        text: 'PDF',
                        onPress: () => {
                            generatePDF(recipeData);
                            navigation.goBack();
                        },
                    },
                    {
                        text: 'WhatsApp',
                        onPress: async () => {
                            try {
                                await Share.share({ message: shareMessage });
                            } catch (error) {
                                console.log(error);
                            }
                            navigation.goBack();
                        },
                    },
                    { text: 'Sair', onPress: () => navigation.goBack() },
                ]);
            } else {
                Alert.alert('Erro', res.error || 'Erro ao publicar recomendação.');
            }
        } catch {
            Alert.alert('Erro', 'Ocorreu uma falha ao enviar.');
        } finally {
            setSubmitting(false);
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
            {/* 1. SELETOR DE CLIENTE */}
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeader}>PRODUTOR DESTINATÁRIO *</Text>
                <TouchableOpacity
                    style={styles.selector}
                    onPress={() => setShowClientModal(true)}
                    activeOpacity={0.8}
                >
                    <View style={styles.selectorInner}>
                        <Ionicons name="people" size={20} color={AGRO_COLORS.primary} />
                        <Text style={[styles.selectorText, selectedClient && styles.selectorTextSelected]}>
                            {selectedClient ? selectedClient.client_name : 'Selecione o Cliente'}
                        </Text>
                    </View>
                    <Ionicons name="chevron-down" size={20} color={AGRO_COLORS.textMuted} />
                </TouchableOpacity>
            </View>

            {/* 2. SELETOR DE PLANTIO / TALHÃO */}
            {selectedClient && (
                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionHeader}>TALHÃO / CULTURA DO CLIENTE (OPCIONAL)</Text>
                    <TouchableOpacity
                        style={styles.selector}
                        onPress={() => setShowPlantingModal(true)}
                        activeOpacity={0.8}
                    >
                        <View style={styles.selectorInner}>
                            <Ionicons name="leaf" size={20} color={AGRO_COLORS.primary} />
                            <Text style={[styles.selectorText, selectedPlanting && styles.selectorTextSelected]}>
                                {selectedPlanting ? `${selectedPlanting.cultura.toUpperCase()} (${selectedPlanting.tipo_plantio})` : 'Selecione o Talhão / Cultura'}
                            </Text>
                        </View>
                        <Ionicons name="chevron-down" size={20} color={AGRO_COLORS.textMuted} />
                    </TouchableOpacity>
                </View>
            )}

            {/* 3. MÉTODO DE APLICAÇÃO */}
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeader}>MÉTODO DE APLICAÇÃO *</Text>
                <View style={styles.tabContainer}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'GOTEJO' && styles.tabActive]}
                        onPress={() => setActiveTab('GOTEJO')}
                    >
                        <Ionicons name="water" size={18} color={activeTab === 'GOTEJO' ? '#FFF' : AGRO_COLORS.primary} />
                        <Text style={[styles.tabText, activeTab === 'GOTEJO' && styles.tabTextActive]}>ADUBAÇÃO GOTEJO</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'FOLIAR' && styles.tabActive]}
                        onPress={() => setActiveTab('FOLIAR')}
                    >
                        <Ionicons name="leaf" size={18} color={activeTab === 'FOLIAR' ? '#FFF' : AGRO_COLORS.primary} />
                        <Text style={[styles.tabText, activeTab === 'FOLIAR' && styles.tabTextActive]}>ADUBAÇÃO FOLIAR</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* 4. TABELA DE PRODUTOS DINÂMICA */}
            <View style={styles.recipeHeaderRow}>
                <Text style={styles.sectionHeader}>PRODUTOS E DOSAGEM *</Text>
                <TouchableOpacity style={styles.addRowBtn} onPress={handleAddRow}>
                    <Ionicons name="add-circle" size={20} color={AGRO_COLORS.primary} />
                    <Text style={styles.addRowText}>ADICIONAR</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.rowsContainer}>
                {recipeRows.map((row, idx) => (
                    <AgroCard key={row.id} style={styles.rowCard}>
                        <View style={styles.rowTop}>
                            <Text style={styles.rowNumber}>Insumo #{idx + 1}</Text>
                            {recipeRows.length > 1 && (
                                <TouchableOpacity onPress={() => handleRemoveRow(row.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                    <Ionicons name="trash-outline" size={20} color={AGRO_COLORS.danger} />
                                </TouchableOpacity>
                            )}
                        </View>

                        <TextInput
                            style={styles.inputField}
                            placeholder="Nome do Produto (Ex: Nitrato de Cálcio)"
                            placeholderTextColor={AGRO_COLORS.textMuted}
                            value={row.product}
                            onChangeText={(v) => handleRowChange(row.id, 'product', v)}
                            onFocus={() => setFocusedRowId(row.id)}
                            onBlur={() => setTimeout(() => setFocusedRowId(null), 200)}
                        />

                        {focusedRowId === row.id && row.product.length > 0 && (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.suggestionsContainer}>
                                {globalProducts
                                    .filter((p) => p.includes(row.product.toUpperCase()))
                                    .slice(0, 5)
                                    .map((p) => (
                                        <TouchableOpacity
                                            key={p}
                                            style={styles.suggestionChip}
                                            onPress={() => {
                                                handleRowChange(row.id, 'product', p);
                                                setFocusedRowId(null);
                                            }}
                                        >
                                            <Text style={styles.suggestionText}>{p}</Text>
                                        </TouchableOpacity>
                                    ))}
                            </ScrollView>
                        )}

                        <View style={styles.rowFields}>
                            <TextInput
                                style={[styles.inputField, { flex: 2 }]}
                                placeholder="Dose (Ex: 10)"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                keyboardType="numeric"
                                value={row.dosage}
                                onChangeText={(v) => handleRowChange(row.id, 'dosage', v)}
                            />
                            <View style={styles.unitSelector}>
                                {['KG', 'GR', 'LT', 'ML', 'MG'].map((u) => (
                                    <TouchableOpacity
                                        key={u}
                                        style={[styles.unitBtn, row.unit === u && styles.unitBtnActive]}
                                        onPress={() => handleRowChange(row.id, 'unit', u)}
                                    >
                                        <Text style={[styles.unitBtnText, row.unit === u && styles.unitBtnTextActive]}>{u}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        <View style={styles.rowFields}>
                            <TextInput
                                style={[styles.inputField, { flex: 2 }]}
                                placeholder="Para cada (Base: 100)"
                                placeholderTextColor={AGRO_COLORS.textMuted}
                                keyboardType="numeric"
                                value={row.baseQty}
                                onChangeText={(v) => handleRowChange(row.id, 'baseQty', v)}
                            />
                            <View style={styles.unitSelector}>
                                {['LT', 'HA', 'PÉS'].map((u) => (
                                    <TouchableOpacity
                                        key={u}
                                        style={[styles.unitBtn, row.baseUnit === u && styles.unitBtnActive]}
                                        onPress={() => handleRowChange(row.id, 'baseUnit', u)}
                                    >
                                        <Text style={[styles.unitBtnText, row.baseUnit === u && styles.unitBtnTextActive]}>{u}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </AgroCard>
                ))}
            </View>

            {/* 5. OBSERVAÇÕES TÉCNICAS */}
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionHeader}>RECOMENDAÇÕES ADICIONAIS & OBSERVAÇÕES</Text>
                <TextInput
                    style={styles.notesInput}
                    placeholder="Escreva recomendações extras (Ex: pH da água, intervalo de aplicação, etc.)"
                    placeholderTextColor={AGRO_COLORS.textMuted}
                    multiline
                    numberOfLines={4}
                    value={notes}
                    onChangeText={setNotes}
                />
            </View>

            <AgroButton
                title="Emitir e Enviar Prescrição"
                icon="send-outline"
                onPress={handlePublish}
                loading={submitting}
                style={styles.submitBtn}
            />

            {/* CLIENT MODAL SELECTOR */}
            <Modal visible={showClientModal} transparent animationType="fade" onRequestClose={() => setShowClientModal(false)}>
                <View style={styles.modalOverlay}>
                    <AgroCard style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Selecione o Cliente</Text>
                            <TouchableOpacity onPress={() => setShowClientModal(false)}>
                                <Ionicons name="close" size={24} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                            {clients.length === 0 ? (
                                <Text style={styles.modalEmptyText}>Nenhum cliente produtor vinculado.</Text>
                            ) : (
                                clients.map((c) => (
                                    <TouchableOpacity
                                        key={c.uuid}
                                        style={styles.modalItem}
                                        onPress={() => handleSelectClient(c)}
                                    >
                                        <Ionicons name="person-outline" size={20} color={AGRO_COLORS.primary} />
                                        <Text style={styles.modalItemText}>{c.client_name}</Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>
                    </AgroCard>
                </View>
            </Modal>

            {/* PLANTING MODAL SELECTOR */}
            <Modal visible={showPlantingModal} transparent animationType="fade" onRequestClose={() => setShowPlantingModal(false)}>
                <View style={styles.modalOverlay}>
                    <AgroCard style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Selecione o Talhão / Cultura</Text>
                            <TouchableOpacity onPress={() => setShowPlantingModal(false)}>
                                <Ionicons name="close" size={24} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                            {plantings.length === 0 ? (
                                <Text style={styles.modalEmptyText}>Nenhum plantio ativo registrado para o cliente.</Text>
                            ) : (
                                plantings.map((p) => (
                                    <TouchableOpacity
                                        key={p.uuid}
                                        style={styles.modalItem}
                                        onPress={() => {
                                            setSelectedPlanting(p);
                                            setShowPlantingModal(false);
                                        }}
                                    >
                                        <Ionicons name="leaf-outline" size={20} color={AGRO_COLORS.primary} />
                                        <Text style={styles.modalItemText}>{p.cultura.toUpperCase()} ({p.tipo_plantio})</Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>
                    </AgroCard>
                </View>
            </Modal>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    sectionBlock: {
        gap: 8,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.textLabel,
        letterSpacing: 0.8,
    },
    selector: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: AGRO_COLORS.surface,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: AGRO_RADIUS.input,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.borderInput,
    },
    selectorInner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    selectorText: {
        fontSize: 15,
        color: AGRO_COLORS.textMuted,
        fontWeight: '600',
    },
    selectorTextSelected: {
        color: AGRO_COLORS.textPrimary,
        fontWeight: '700',
    },
    tabContainer: {
        flexDirection: 'row',
        gap: 10,
    },
    tab: {
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        borderRadius: AGRO_RADIUS.button,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.primary,
        backgroundColor: AGRO_COLORS.surface,
    },
    tabActive: {
        backgroundColor: AGRO_COLORS.primary,
    },
    tabText: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    tabTextActive: {
        color: '#FFF',
    },
    recipeHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 4,
    },
    addRowBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: AGRO_RADIUS.chip,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    addRowText: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    rowsContainer: {
        gap: 12,
    },
    rowCard: {
        gap: 12,
    },
    rowTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    rowNumber: {
        fontSize: 13,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    rowFields: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
    },
    inputField: {
        minHeight: 48,
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.input,
        paddingVertical: 10,
        paddingHorizontal: 14,
        fontSize: 16,
        fontWeight: '600',
        color: AGRO_COLORS.textPrimary,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.borderInput,
    },
    unitSelector: {
        flex: 3,
        flexDirection: 'row',
        gap: 4,
        alignItems: 'center',
    },
    unitBtn: {
        flex: 1,
        minHeight: 44,
        borderRadius: 10,
        backgroundColor: AGRO_COLORS.background,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    unitBtnActive: {
        backgroundColor: AGRO_COLORS.primary,
        borderColor: AGRO_COLORS.primary,
    },
    unitBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.textMuted,
    },
    unitBtnTextActive: {
        color: '#FFF',
    },
    suggestionsContainer: {
        flexDirection: 'row',
        paddingVertical: 4,
    },
    suggestionChip: {
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: AGRO_RADIUS.chip,
        marginRight: 8,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    suggestionText: {
        color: AGRO_COLORS.primary,
        fontSize: 12,
        fontWeight: '700',
    },
    notesInput: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.input,
        padding: 14,
        fontSize: 16,
        color: AGRO_COLORS.textPrimary,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.borderInput,
        minHeight: 100,
        textAlignVertical: 'top',
    },
    submitBtn: {
        marginTop: 6,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        padding: 20,
    },
    modalCard: {
        maxHeight: '75%',
        gap: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderColor: AGRO_COLORS.border,
        paddingBottom: 12,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    modalList: {
        maxHeight: 360,
    },
    modalEmptyText: {
        color: AGRO_COLORS.textMuted,
        fontSize: 14,
        textAlign: 'center',
        marginVertical: 20,
        fontWeight: '600',
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    modalItemText: {
        fontSize: 15,
        color: AGRO_COLORS.textPrimary,
        fontWeight: '700',
    },
});
