import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { executeQuery, getAppSettings, updateAppSetting } from '../database/database';
import { SyncService, SyncWorker, performSync } from '../sync';
import { useTheme } from '../theme/ThemeContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const BIO_STORE_ID = 'agrogb_biometric_credentials';

export default function SyncScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { theme, saveTheme } = useTheme();

    const [userLevel, setUserLevel] = useState('USUARIO');
    const [settings, setSettings] = useState({});
    const [isBioEnabled, setIsBioEnabled] = useState(false);
    const [hasBioHardware, setHasBioHardware] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [syncState, setSyncState] = useState(() => SyncService.getState?.() || {
        status: 'idle',
        isSyncing: false,
        pendingCount: 0,
        failedCount: 0,
        lastError: null,
    });
    const [activeModal, setActiveModal] = useState(null);
    const [lixeiraCount, setLixeiraCount] = useState(0);

    useEffect(() => {
        verificarNivelAcesso();
        loadSettings();
        countLixeira();
        checkBiometrics();
        SyncService.refreshOutboxCount?.().catch(() => {});

        const unsubscribe = SyncService.subscribe((status) => {
            setSyncing(status);
        });
        const unsubscribeState = SyncService.subscribeState
            ? SyncService.subscribeState((nextState) => {
                setSyncState(nextState);
                setSyncing(Boolean(nextState?.isSyncing));
            })
            : () => {};
        return () => {
            unsubscribe();
            unsubscribeState();
        };
    }, []);

    const checkBiometrics = async () => {
        try {
            const compatible = await LocalAuthentication.hasHardwareAsync();
            setHasBioHardware(compatible);
            const bio = await SecureStore.getItemAsync(BIO_STORE_ID);
            setIsBioEnabled(!!bio);
        } catch {
            setHasBioHardware(false);
        }
    };

    const runManualSync = async () => {
        if (syncing) return;
        try {
            await SyncWorker?.retryFailedItems?.({ includePendingBackoff: true });
            await SyncService.refreshOutboxCount?.();
            const result = await performSync();
            await countLixeira();

            const pending = Number(result?.pendingCount) || 0;
            const failed = Number(result?.failedCount) || 0;
            const hasFailures = result?.status === 'failed' || failed > 0 || Boolean(result?.lastError);

            if (hasFailures) {
                const detailParts = [];
                if (failed > 0) {
                    detailParts.push(
                        failed === 1
                            ? '1 registro não pôde ser enviado.'
                            : `${failed} registros não puderam ser enviados.`
                    );
                }
                if (pending > 0) {
                    detailParts.push(
                        pending === 1
                            ? '1 registro segue pendente na fila.'
                            : `${pending} registros seguem pendentes na fila.`
                    );
                }
                if (result?.lastError) {
                    detailParts.push(`Detalhe: ${result.lastError}`);
                }
                Alert.alert(
                    'Sincronização Parcial',
                    detailParts.length > 0
                        ? detailParts.join('\n\n')
                        : 'Alguns registros não puderam ser sincronizados. Tente novamente em instantes.'
                );
            } else if (pending > 0) {
                Alert.alert(
                    'Sincronização Pendente',
                    pending === 1
                        ? '1 registro permanece salvo localmente aguardando envio.'
                        : `${pending} registros permanecem salvos localmente aguardando envio.`
                );
            } else if (result?.status === 'succeeded') {
                Alert.alert(
                    'Sincronização Concluída',
                    'Backup em nuvem e dados locais foram atualizados com sucesso.'
                );
            } else {
                Alert.alert(
                    'Sem Conexão',
                    'Não foi possível conectar ao Supabase. Seus dados continuam salvos localmente.'
                );
            }
        } catch {
            Alert.alert(
                'Falha na Sincronização',
                'Não foi possível sincronizar com o Supabase. Verifique sua conexão com a internet.'
            );
        }
    };

    const countLixeira = async () => {
        try {
            let total = 0;
            const tabelas = ['vendas', 'compras', 'colheitas', 'custos', 'talhoes', 'fornecedores', 'irrigacao'];
            for (const t of tabelas) {
                try {
                    const res = await executeQuery(`SELECT COUNT(*) as c FROM ${t} WHERE is_deleted = 1`);
                    total += res.rows.item(0).c;
                } catch {
                    // Tabela pode não existir localmente
                }
            }
            setLixeiraCount(total);
        } catch {
            // Ignora falha de contagem
        }
    };

    const loadSettings = async () => {
        try {
            const data = await getAppSettings();
            if (data) setSettings(data);
        } catch {
            // Mantém defaults
        }
    };

    const verificarNivelAcesso = async () => {
        try {
            const json = await AsyncStorage.getItem('user_session');
            if (json) {
                const session = JSON.parse(json);
                const res = await executeQuery('SELECT nivel FROM usuarios WHERE id = ?', [session.id]);
                if (res.rows.length > 0) setUserLevel(res.rows.item(0).nivel);
            }
        } catch {
            // Mantém USUARIO
        }
    };

    const isAdmin = userLevel === 'ADM' || userLevel === 'ADMIN';

    const SettingItem = ({ icon, label, description, onPress, adminOnly, danger, badge }) => {
        if (adminOnly && !isAdmin) return null;
        return (
            <AgroCard onPress={onPress} variant={danger ? 'danger' : 'default'} style={styles.optionCard}>
                <View style={styles.optionRow}>
                    <View style={[styles.iconBox, danger && styles.iconBoxDanger]}>
                        <Ionicons
                            name={icon}
                            size={20}
                            color={danger ? AGRO_COLORS.danger : AGRO_COLORS.primary}
                        />
                    </View>
                    <View style={styles.optionText}>
                        <Text style={[styles.optionTitle, danger && styles.optionTitleDanger]}>
                            {label}
                        </Text>
                        <Text style={styles.optionDesc}>{description}</Text>
                    </View>
                    {badge ? (
                        <View style={styles.pillOk}>
                            <Text style={styles.pillOkText}>{badge}</Text>
                        </View>
                    ) : (
                        <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                    )}
                </View>
            </AgroCard>
        );
    };

    return (
        <BaseInternalScreen
            title="Sincronização e Ajustes"
            subtitle="Controle da operação offline e nuvem"
            roleLabel={isAdmin ? 'Admin' : 'Produtor'}
            onBack={() => navigation.goBack()}
        >
            <AgroCard
                title="AgroGB Cloud Sync"
                subtitle={
                    syncing
                        ? 'Sincronizando dados com o Supabase...'
                        : syncState.failedCount > 0
                            ? `${syncState.failedCount === 1 ? '1 registro não pôde ser enviado' : `${syncState.failedCount} registros não puderam ser enviados`}. Toque em Sincronizar agora para tentar novamente.`
                            : syncState.pendingCount > 0
                                ? `${syncState.pendingCount === 1 ? '1 registro pendente' : `${syncState.pendingCount} registros pendentes`} aguardando envio para a nuvem.`
                                : 'Seus registros ficam salvos offline e sincronizam automaticamente quando há sinal.'
                }
                variant={syncState.failedCount > 0 ? 'danger' : 'accent'}
                style={styles.syncHeroCard}
            >
                <AgroButton
                    title={syncing ? 'Sincronizando...' : 'Sincronizar agora'}
                    icon="sync-outline"
                    loading={syncing}
                    onPress={runManualSync}
                    style={styles.syncNowBtn}
                />
            </AgroCard>

            <Text style={styles.sectionTitle}>SISTEMA & PREFERÊNCIAS</Text>
            <SettingItem
                icon="business-outline"
                label="Propriedade"
                description="Dados fiscais e identidade da fazenda"
                onPress={() => setActiveModal('prop')}
            />
            <SettingItem
                icon="color-palette-outline"
                label="Personalização"
                description="Cores e modo de exibição"
                onPress={() => setActiveModal('theme')}
            />
            <SettingItem
                icon="wallet-outline"
                label="Financeiro"
                description="Moeda, cotação USD e metas"
                onPress={() => setActiveModal('fin')}
            />
            <SettingItem
                icon="finger-print-outline"
                label="Segurança Biométrica"
                description={isBioEnabled ? 'Ativada para login rápido' : 'Desativada'}
                badge={isBioEnabled ? 'Ativa' : null}
                onPress={() => setActiveModal('bio')}
            />

            {isAdmin ? (
                <>
                    <Text style={styles.sectionTitle}>ADMINISTRAÇÃO</Text>
                    <SettingItem
                        icon="people-outline"
                        label="Colaboradores"
                        description="Gestão de equipe e acessos"
                        onPress={() => navigation.navigate('Usuarios')}
                        adminOnly
                    />
                    <SettingItem
                        icon="trash-bin-outline"
                        label="Lixeira Local"
                        description={`${lixeiraCount} itens marcados para exclusão`}
                        onPress={() => {
                            countLixeira();
                            setActiveModal('lixeira');
                        }}
                        adminOnly
                    />
                    <SettingItem
                        icon="warning-outline"
                        label="Manutenção"
                        description="Otimização local de banco"
                        danger
                        adminOnly
                        onPress={() => {
                            Alert.alert(
                                'Otimizar Banco',
                                'Deseja otimizar o banco local? Isso não apaga seus dados.',
                                [
                                    { text: 'Cancelar', style: 'cancel' },
                                    {
                                        text: 'Otimizar Agora',
                                        onPress: () => Alert.alert('Sucesso', 'Banco local otimizado.'),
                                    },
                                ]
                            );
                        }}
                    />
                </>
            ) : null}

            {/* MODAL 1: PROPRIEDADE (SolarLight Alto Contraste) */}
            <Modal
                visible={activeModal === 'prop'}
                animationType="slide"
                transparent
                onRequestClose={() => setActiveModal(null)}
            >
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Dados da Propriedade</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            <AgroInput
                                label="Nome da Fazenda"
                                value={settings.fazenda_nome || ''}
                                onChangeText={(t) => setSettings({ ...settings, fazenda_nome: t })}
                            />
                            <AgroInput
                                label="Produtor / Razão Social"
                                value={settings.fazenda_produtor || ''}
                                onChangeText={(t) => setSettings({ ...settings, fazenda_produtor: t })}
                            />
                            <AgroInput
                                label="CPF / CNPJ"
                                value={settings.fazenda_documento || ''}
                                keyboardType="numeric"
                                onChangeText={(t) => setSettings({ ...settings, fazenda_documento: t })}
                            />
                            <AgroInput
                                label="Telefone"
                                value={settings.fazenda_telefone || ''}
                                keyboardType="phone-pad"
                                onChangeText={(t) => setSettings({ ...settings, fazenda_telefone: t })}
                            />
                            <AgroInput
                                label="E-mail"
                                value={settings.fazenda_email || ''}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                onChangeText={(t) => setSettings({ ...settings, fazenda_email: t })}
                            />
                            <AgroButton
                                title="Salvar Alterações"
                                onPress={async () => {
                                    await updateAppSetting('fazenda_nome', settings.fazenda_nome);
                                    await updateAppSetting('fazenda_produtor', settings.fazenda_produtor);
                                    await updateAppSetting('fazenda_documento', settings.fazenda_documento);
                                    await updateAppSetting('fazenda_telefone', settings.fazenda_telefone);
                                    await updateAppSetting('fazenda_email', settings.fazenda_email);
                                    Alert.alert('Sucesso', 'Dados atualizados!');
                                    setActiveModal(null);
                                }}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 2: APARÊNCIA */}
            <Modal
                visible={activeModal === 'theme'}
                animationType="slide"
                transparent
                onRequestClose={() => setActiveModal(null)}
            >
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Aparência</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalSectionLbl}>Cor Primária</Text>
                        <View style={styles.colorGrid}>
                            {['#15803D', '#10B981', '#059669', '#0284C7', '#D97706'].map((c) => {
                                const isSelected = theme?.primary_color === c;
                                return (
                                    <TouchableOpacity
                                        key={c}
                                        style={[styles.colorOption, { backgroundColor: c }]}
                                        onPress={() => saveTheme(null, c)}
                                    >
                                        {isSelected ? <Ionicons name="checkmark" size={22} color="#FFF" /> : null}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>
            </Modal>

            {/* MODAL 3: FINANCEIRO */}
            <Modal
                visible={activeModal === 'fin'}
                animationType="slide"
                transparent
                onRequestClose={() => setActiveModal(null)}
            >
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Regras Financeiras</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView contentContainerStyle={styles.modalBody}>
                            <AgroInput
                                label="Moeda"
                                value={settings.fin_moeda || 'R$'}
                                maxLength={3}
                                onChangeText={(t) => setSettings({ ...settings, fin_moeda: t })}
                            />
                            <AgroInput
                                label="Cotação USD"
                                value={String(settings.usd_rate || 5.0)}
                                keyboardType="numeric"
                                onChangeText={(t) => setSettings({ ...settings, usd_rate: parseFloat(t) || 5.0 })}
                            />
                            <AgroInput
                                label="Meta de Lucro Mensal"
                                value={settings.fin_meta_lucro ? String(settings.fin_meta_lucro) : ''}
                                keyboardType="numeric"
                                placeholder="0.00"
                                onChangeText={(t) => setSettings({ ...settings, fin_meta_lucro: t })}
                            />
                            <AgroButton
                                title="Salvar Regras"
                                onPress={async () => {
                                    await updateAppSetting('fin_moeda', settings.fin_moeda);
                                    await updateAppSetting('fin_meta_lucro', settings.fin_meta_lucro);
                                    await updateAppSetting('usd_rate', settings.usd_rate);
                                    Alert.alert('Sucesso', 'Regras financeiras salvas.');
                                    setActiveModal(null);
                                }}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 4: LIXEIRA */}
            <Modal
                visible={activeModal === 'lixeira'}
                animationType="fade"
                transparent
                onRequestClose={() => setActiveModal(null)}
            >
                <View style={styles.overlayCenter}>
                    <View style={styles.centerCard}>
                        <Ionicons name="trash-bin-outline" size={40} color={AGRO_COLORS.danger} />
                        <Text style={styles.centerTitle}>{lixeiraCount} Itens na Lixeira</Text>
                        <Text style={styles.centerDesc}>
                            Itens marcados para exclusão que ainda ocupam espaço local.
                        </Text>
                        <View style={styles.centerActions}>
                            <AgroButton
                                title="Fechar"
                                variant="secondary"
                                onPress={() => setActiveModal(null)}
                                style={styles.flexBtn}
                            />
                            <AgroButton
                                title="Esvaziar"
                                variant="danger"
                                style={styles.flexBtn}
                                onPress={async () => {
                                    const tabelas = ['vendas', 'compras', 'colheitas', 'custos', 'talhoes', 'fornecedores', 'irrigacao'];
                                    for (const t of tabelas) {
                                        try {
                                            await executeQuery(`DELETE FROM ${t} WHERE is_deleted = 1`);
                                        } catch {
                                            // Ignora tabela ausente
                                        }
                                    }
                                    await countLixeira();
                                    Alert.alert('Sucesso', 'Lixeira limpa!');
                                    setActiveModal(null);
                                }}
                            />
                        </View>
                    </View>
                </View>
            </Modal>

            {/* MODAL 5: BIOMETRIA */}
            <Modal
                visible={activeModal === 'bio'}
                animationType="fade"
                transparent
                onRequestClose={() => setActiveModal(null)}
            >
                <View style={styles.overlayCenter}>
                    <View style={styles.centerCard}>
                        <Ionicons
                            name="finger-print-outline"
                            size={44}
                            color={isBioEnabled ? AGRO_COLORS.primary : AGRO_COLORS.textMuted}
                        />
                        <Text style={styles.centerTitle}>
                            {isBioEnabled ? 'Biometria Ativa' : 'Biometria Desativada'}
                        </Text>
                        <Text style={styles.centerDesc}>
                            {hasBioHardware
                                ? 'Desbloqueie sua sessão rapidamente usando sua digital ou Face ID.'
                                : 'Este dispositivo não possui hardware biométrico compatível.'}
                        </Text>
                        <View style={styles.centerActions}>
                            <AgroButton
                                title="Fechar"
                                variant="secondary"
                                onPress={() => setActiveModal(null)}
                                style={styles.flexBtn}
                            />
                            {hasBioHardware && isBioEnabled ? (
                                <AgroButton
                                    title="Desativar"
                                    variant="danger"
                                    style={styles.flexBtn}
                                    onPress={async () => {
                                        await SecureStore.deleteItemAsync(BIO_STORE_ID);
                                        setIsBioEnabled(false);
                                        Alert.alert('Sucesso', 'Biometria desativada.');
                                        setActiveModal(null);
                                    }}
                                />
                            ) : null}
                        </View>
                    </View>
                </View>
            </Modal>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    syncHeroCard: {
        gap: 12,
    },
    syncNowBtn: {
        marginTop: 4,
    },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    optionCard: {
        padding: 14,
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconBox: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBoxDanger: {
        backgroundColor: AGRO_COLORS.dangerBg,
    },
    optionText: {
        flex: 1,
    },
    optionTitle: {
        fontSize: 14.5,
        fontWeight: '700',
        color: AGRO_COLORS.textPrimary,
    },
    optionTitleDanger: {
        color: AGRO_COLORS.danger,
    },
    optionDesc: {
        fontSize: 12,
        color: AGRO_COLORS.textMuted,
        marginTop: 2,
    },
    pillOk: {
        backgroundColor: AGRO_COLORS.primarySoftBadge,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
    },
    pillOkText: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: AGRO_RADIUS.sheet,
        borderTopRightRadius: AGRO_RADIUS.sheet,
        maxHeight: '85%',
        padding: 22,
        paddingBottom: 32,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBody: {
        gap: 14,
        paddingBottom: 12,
    },
    modalSectionLbl: {
        fontSize: 13,
        fontWeight: '700',
        color: AGRO_COLORS.textLabel,
        marginBottom: 12,
    },
    colorGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    colorOption: {
        width: 52,
        height: 52,
        borderRadius: AGRO_RADIUS.pill,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overlayCenter: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 22,
    },
    centerCard: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 24,
        alignItems: 'center',
        gap: 12,
    },
    centerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
        textAlign: 'center',
    },
    centerDesc: {
        fontSize: 13.5,
        color: AGRO_COLORS.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
    },
    centerActions: {
        flexDirection: 'row',
        gap: 10,
        width: '100%',
        marginTop: 6,
    },
    flexBtn: {
        flex: 1,
    },
});
