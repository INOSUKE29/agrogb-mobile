import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import * as Updates from 'expo-updates';
import { ErrorService } from '../../services/ErrorService';
import { Ionicons } from '@expo/vector-icons';

/**
 * ErrorBoundary - AgroGB Resilience UI 🛡️
 * Captura erros de renderização e oferece uma saída amigável ao usuário.
 */
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, componentStack: '', exportingPdf: false };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ componentStack: errorInfo?.componentStack || '' });
        // Envia para o serviço de monitoramento
        ErrorService.logError('GlobalErrorBoundary', error, errorInfo?.componentStack || '');
    }

    handleRestart = async () => {
        try {
            await Updates.reloadAsync();
        } catch {
            this.setState({ hasError: false, error: null, componentStack: '' });
        }
    };

    handleExportPdf = async () => {
        if (this.state.exportingPdf) return;
        this.setState({ exportingPdf: true });
        try {
            await ErrorService.generateErrorPdfReport(this.state.error, this.state.componentStack);
        } finally {
            this.setState({ exportingPdf: false });
        }
    };

    handleReport = () => {
        ErrorService.reportLatestError(this.state.error);
    };

    handleSupport = () => {
        ErrorService.sendToSupportWhatsApp(this.state.error);
    };

    render() {
        if (this.state.hasError) {
            const fullDetails = [
                this.state.error?.stack || this.state.error?.toString() || 'Erro desconhecido.',
                this.state.componentStack ? `\nComponent Stack:${this.state.componentStack}` : ''
            ].join('\n');

            return (
                <View style={styles.container}>
                    <View style={styles.card}>
                        <Ionicons name="alert-circle" size={64} color="#DC2626" />
                        <Text style={styles.title}>Ops! Algo deu errado.</Text>
                        <Text style={styles.subtitle}>
                            Ocorreu um erro inesperado no aplicativo.
                            {this.state.error && `\n\nErro: ${this.state.error.message}`}
                        </Text>
                        {this.state.error && (
                            <ScrollView style={{ maxHeight: 180, width: '100%', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', padding: 10, borderRadius: 10, marginBottom: 18 }}>
                                <Text selectable={true} style={{ fontSize: 11, color: '#B91C1C', fontFamily: 'monospace' }}>
                                    {fullDetails}
                                </Text>
                            </ScrollView>
                        )}

                        <TouchableOpacity
                            style={styles.buttonPrimary}
                            onPress={this.handleRestart}
                        >
                            <Text style={styles.buttonText}>Recarregar Aplicativo</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.buttonPdf}
                            onPress={this.handleExportPdf}
                            disabled={this.state.exportingPdf}
                        >
                            <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
                            <Text style={styles.buttonPdfText}>
                                {this.state.exportingPdf ? 'Gerando PDF...' : 'Enviar Relatório em PDF'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.buttonSecondary}
                            onPress={this.handleReport}
                        >
                            <Ionicons name="share-social-outline" size={20} color="#475569" />
                            <Text style={styles.secondaryText}>Compartilhar Log (Texto)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.buttonSecondary, { marginTop: 10, borderColor: '#15803D', backgroundColor: '#ECFDF5' }]}
                            onPress={this.handleSupport}
                        >
                            <Ionicons name="logo-whatsapp" size={20} color="#15803D" />
                            <Text style={[styles.secondaryText, { color: '#15803D' }]}>Falar com o Suporte</Text>
                        </TouchableOpacity>

                        <Text style={styles.footer}>AgroGB • Sistema de Monitoramento Ativo</Text>
                    </View>
                </View>
            );
        }

        return this.props.children;
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24
    },
    card: {
        backgroundColor: '#FFF',
        padding: 32,
        borderRadius: 24,
        alignItems: 'center',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#111827',
        marginTop: 20,
        marginBottom: 12
    },
    subtitle: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 30
    },
    buttonPrimary: {
        backgroundColor: '#15803D',
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 14,
        width: '100%',
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10
    },
    buttonText: {
        color: '#FFF',
        fontWeight: 'bold',
        fontSize: 16
    },
    buttonPdf: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#DC2626',
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 14,
        width: '100%',
        minHeight: 48,
        marginBottom: 10
    },
    buttonPdfText: {
        marginLeft: 8,
        color: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 15
    },
    buttonSecondary: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        width: '100%',
        minHeight: 48,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 14
    },
    secondaryText: {
        marginLeft: 8,
        color: '#4B5563',
        fontWeight: '600'
    },
    footer: {
        marginTop: 30,
        fontSize: 10,
        color: '#9CA3AF'
    }
});

export default ErrorBoundary;
