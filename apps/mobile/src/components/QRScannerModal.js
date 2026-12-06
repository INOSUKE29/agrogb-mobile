import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { BarCodeScanner } from 'expo-barcode-scanner';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { parseFieldQrData } from '../utils/qrFieldParser';

/**
 * QRScannerModal
 * Leitor reutilizável de QR Code e códigos de barras em campo (100% offline).
 * Mantém entrada manual como fallback imediato em todos os estados.
 */
export default function QRScannerModal({
    visible,
    title = 'Ler QR Code',
    hint = 'Aponte a câmera para o código do lote ou produto',
    onScan,
    onClose,
}) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const [permissionStatus, setPermissionStatus] = useState('loading'); // 'loading' | 'granted' | 'denied'
    const [scanned, setScanned] = useState(false);

    const requestPermission = useCallback(async () => {
        setPermissionStatus('loading');
        try {
            const { status } = await BarCodeScanner.requestPermissionsAsync();
            setPermissionStatus(status === 'granted' ? 'granted' : 'denied');
        } catch (err) {
            console.warn('[QRScannerModal] Erro ao solicitar permissão de câmera:', err?.message || err);
            setPermissionStatus('denied');
        }
    }, []);

    useEffect(() => {
        if (visible) {
            setScanned(false);
            requestPermission();
        }
    }, [visible, requestPermission]);

    const handleBarCodeScanned = ({ data }) => {
        if (scanned) return;
        setScanned(true);
        const parsed = parseFieldQrData(data);
        onScan?.({ raw: String(data || ''), parsed });
        onClose?.();
    };

    return (
        <Modal
            visible={Boolean(visible)}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
                <View style={[styles.sheet, { backgroundColor: colors.modal, borderColor: colors.border }]}>
                    <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />

                    <View style={styles.header}>
                        <View style={styles.headerTitleWrap}>
                            <Ionicons name="qr-code-outline" size={22} color={colors.primary} />
                            <Text style={[styles.title, { color: colors.textPrimary }]}>
                                {title}
                            </Text>
                        </View>
                        <TouchableOpacity
                            testID="qr-scanner-close"
                            accessibilityRole="button"
                            accessibilityLabel="Fechar leitor de QR Code"
                            onPress={onClose}
                            style={[styles.closeBtn, { minWidth: minTouchHeight, minHeight: minTouchHeight }]}
                        >
                            <Ionicons name="close" size={24} color={colors.textPrimary} />
                        </TouchableOpacity>
                    </View>

                    {permissionStatus === 'loading' ? (
                        <View style={styles.stateBox}>
                            <ActivityIndicator size="large" color={colors.primary} />
                            <Text style={[styles.stateText, { color: colors.textSecondary }]}>
                                Verificando permissão da câmera...
                            </Text>
                        </View>
                    ) : permissionStatus === 'denied' ? (
                        <View style={styles.stateBox}>
                            <Ionicons name="camera-outline" size={36} color={colors.warning} />
                            <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
                                Permissão de câmera necessária
                            </Text>
                            <Text style={[styles.stateText, { color: colors.textSecondary }]}>
                                Libere o acesso à câmera nas configurações ou toque abaixo para digitar manualmente.
                            </Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                onPress={requestPermission}
                                style={[
                                    styles.primaryBtn,
                                    { minHeight: minTouchHeight, backgroundColor: colors.primary },
                                ]}
                            >
                                <Text style={[styles.primaryBtnText, { color: colors.textOnPrimary }]}>
                                    Tentar novamente
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.cameraSection}>
                            <Text style={[styles.hintText, { color: colors.textSecondary }]}>
                                {hint}
                            </Text>
                            <View style={[styles.cameraFrame, { borderColor: colors.primary }]}>
                                <BarCodeScanner
                                    onBarCodeScanned={scanned ? undefined : handleBarCodeScanned}
                                    style={StyleSheet.absoluteFillObject}
                                />
                                <View
                                    pointerEvents="none"
                                    style={[styles.reticle, { borderColor: colors.accent }]}
                                />
                            </View>
                        </View>
                    )}

                    <TouchableOpacity
                        testID="qr-scanner-manual-fallback"
                        accessibilityRole="button"
                        onPress={onClose}
                        style={[
                            styles.secondaryBtn,
                            {
                                minHeight: minTouchHeight,
                                backgroundColor: colors.bgSec,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                            Digitar manualmente
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    sheet: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderTopWidth: 1,
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 24,
        gap: 14,
    },
    handle: {
        width: 44,
        height: 5,
        borderRadius: 999,
        alignSelf: 'center',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerTitleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
    },
    closeBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    cameraSection: {
        gap: 10,
    },
    hintText: {
        fontSize: 15,
        textAlign: 'center',
        lineHeight: 20,
    },
    cameraFrame: {
        height: 280,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    reticle: {
        width: 190,
        height: 190,
        borderRadius: 16,
        borderWidth: 3,
    },
    stateBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 28,
        paddingHorizontal: 12,
        gap: 12,
    },
    stateTitle: {
        fontSize: 17,
        fontWeight: '800',
        textAlign: 'center',
    },
    stateText: {
        fontSize: 15,
        textAlign: 'center',
        lineHeight: 22,
    },
    primaryBtn: {
        borderRadius: 12,
        paddingHorizontal: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    primaryBtnText: {
        fontSize: 16,
        fontWeight: '700',
    },
    secondaryBtn: {
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 16,
    },
    secondaryBtnText: {
        fontSize: 16,
        fontWeight: '700',
    },
});
