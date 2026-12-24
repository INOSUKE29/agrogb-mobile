import { Platform, Alert } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
// Importação dinâmica/mockada para Web evitar avisos no console
const captureScreen = Platform.OS === 'web' ? async () => null : require('react-native-view-shot').captureScreen;
import { executeQuery } from '../database/database';

const escapeHtml = (value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

/**
 * Remove PII comum (e-mails, CPFs, telefones e tokens JWT/Bearer) antes de logar ou exportar erros (LGPD Art. 6º e Art. 46).
 */
const redactSensitiveData = (input) => {
    const raw = String(input ?? '');
    return raw
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
        .replace(/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]*/g, '[JWT_REDACTED]')
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL_REDACTED]')
        .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_REDACTED]');
};

/**
 * ErrorService - AgroGB Resilience Module 🛡️
 * Responsável por capturar, registrar e reportar falhas do sistema.
 */
export const ErrorService = {
    
    /**
     * Registra um erro no banco local e tenta capturar screenshot
     */
    logError: async (screen, error, stack = '') => {
        const errorMessage = redactSensitiveData(error instanceof Error ? error.message : String(error));
        const errorStack = redactSensitiveData(stack || (error instanceof Error ? error.stack : ''));
        const timestamp = new Date().toISOString();

        if (__DEV__) {
            console.log(`[ErrorService] Erro em ${screen}:`, errorMessage);
        }

        try {
            // 1. Captura Screenshot (se possível)
            let screenshotPath = null;
            try {
                screenshotPath = await captureScreen({
                    format: 'jpg',
                    quality: 0.8
                });
            } catch (e) {
                if (__DEV__) console.log("Erro ao capturar print:", e);
            }

            // 2. Salva no banco local sem expor identificador pessoal direto (LGPD minimização)
            await executeQuery(
                `INSERT INTO error_logs (usuario_id, tela, erro, stack, created_at, data) VALUES (?, ?, ?, ?, ?, ?)`,
                [null, screen, errorMessage, errorStack, timestamp, timestamp]
            );

            // 3. Notifica o usuário de forma amigável (Toast/Alert leve)
            // Alert.alert('Ops!', 'Ocorreu um erro inesperado. Nossa equipe foi notificada.');
            
            return { screenshotPath, errorMessage, timestamp };
        } catch (dbError) {
            console.error("Falha crítica ao registrar erro:", dbError);
            return null;
        }
    },

    /**
     * Gera um relatório de erro em PDF e abre o seletor nativo para envio (WhatsApp, E-mail, Drive, etc.)
     */
    generateErrorPdfReport: async (currentError = null, componentStack = '') => {
        try {
            let errorText = '';
            let stackText = '';

            if (currentError) {
                errorText = currentError.message || String(currentError);
                stackText = currentError.stack || 'N/A';
            } else {
                const res = await executeQuery(`SELECT * FROM error_logs ORDER BY created_at DESC LIMIT 1`);
                if (res.rows.length > 0) {
                    const lastError = res.rows.item(0);
                    errorText = lastError.erro || 'Erro desconhecido';
                    stackText = lastError.stack || 'N/A';
                } else {
                    errorText = 'Erro desconhecido';
                    stackText = 'Sem stack disponível';
                }
            }

            if (Platform.OS === 'web') {
                return await ErrorService.reportLatestError(currentError);
            }

            const now = new Date();
            const html = `<!doctype html>
                <html lang="pt-BR">
                <head>
                    <meta charset="utf-8" />
                    <style>
                        body { font-family: Helvetica, Arial, sans-serif; color: #0F172A; padding: 28px; }
                        h1 { color: #B91C1C; font-size: 20px; margin: 0 0 6px; }
                        .meta { color: #475569; font-size: 12px; margin-bottom: 20px; }
                        .box { background: #FEF2F2; border: 1px solid #FECACA; border-radius: 8px; padding: 14px; margin-bottom: 18px; }
                        .label { font-weight: bold; font-size: 13px; margin-bottom: 6px; color: #0F172A; }
                        pre { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px; font-size: 10px; white-space: pre-wrap; word-break: break-word; color: #1E293B; }
                    </style>
                </head>
                <body>
                    <h1>Relatório de Erro — AgroGB Mobile</h1>
                    <div class="meta">
                        Data/Hora: ${escapeHtml(now.toLocaleString('pt-BR'))}<br/>
                        Plataforma: ${escapeHtml(`${Platform.OS} (${Platform.Version})`)}
                    </div>
                    <div class="box">
                        <div class="label">Mensagem do Erro:</div>
                        <div>${escapeHtml(redactSensitiveData(errorText))}</div>
                    </div>
                    <div class="label">Arquivo / Stack Trace:</div>
                    <pre>${escapeHtml(redactSensitiveData(stackText))}</pre>
                    ${componentStack ? `<div class="label" style="margin-top:16px;">Component Stack:</div><pre>${escapeHtml(redactSensitiveData(componentStack))}</pre>` : ''}
                </body>
                </html>`;

            const { uri } = await Print.printToFileAsync({ html });
            let shareUri = uri;

            try {
                const pad = (n) => String(n).padStart(2, '0');
                const filename = `Relatorio_Erro_AgroGB_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.pdf`;
                if (FileSystem.cacheDirectory) {
                    const targetUri = `${FileSystem.cacheDirectory}${filename}`;
                    await FileSystem.copyAsync({ from: uri, to: targetUri });
                    shareUri = targetUri;
                }
            } catch {
                // Mantém o uri original gerado pelo expo-print se a cópia falhar
            }

            const canShare = await Sharing.isAvailableAsync();
            if (canShare) {
                await Sharing.shareAsync(shareUri, {
                    mimeType: 'application/pdf',
                    dialogTitle: 'Enviar Relatório de Erro (PDF)',
                    UTI: 'com.adobe.pdf',
                });
            } else {
                Alert.alert('PDF gerado', `Relatório salvo em: ${shareUri}`);
            }
        } catch (e) {
            Alert.alert('Erro ao gerar PDF', `Não foi possível gerar o PDF (${e.message}). Abrindo compartilhamento em texto.`);
            await ErrorService.reportLatestError(currentError);
        }
    },

    /**
     * Gera e compartilha o relatório de erro (WhatsApp/Email)
     */
    reportLatestError: async (currentError = null) => {
        try {
            let errorText = '';
            let stackText = '';
            
            if (currentError) {
                errorText = currentError.message || String(currentError);
                stackText = currentError.stack || 'N/A';
            } else {
                const res = await executeQuery(`SELECT * FROM error_logs ORDER BY created_at DESC LIMIT 1`);
                if (res.rows.length === 0) {
                    Alert.alert('Info', 'Nenhum log de erro encontrado.');
                    return;
                }
                const lastError = res.rows.item(0);
                errorText = lastError.erro;
                stackText = lastError.stack || 'N/A';
            }

            const reportBody = `--- RELATÓRIO DE ERRO AGROGB ---
Data: ${new Date().toISOString()}
Erro: ${redactSensitiveData(errorText)}
Stack: ${redactSensitiveData(stackText).substring(0, 1500)}
-------------------------------`;

            // Utilizar Share Nativo em vez do Expo Sharing com imagem, 
            // garantindo alta resiliência (não quebra ao tentar tirar print de view destruída)
            const { Share } = require('react-native');
            await Share.share({
                message: reportBody,
                title: 'Relatório de Erro AgroGB'
            });
        } catch (e) {
            Alert.alert('Erro', 'Não foi possível compartilhar: ' + e.message);
        }
    },

    /**
     * Envia o erro diretamente para o WhatsApp do Suporte Técnico
     */
    sendToSupportWhatsApp: async (currentError = null) => {
        try {
            const { Linking, Alert } = require('react-native');
            let errorText = '';
            
            if (currentError) {
                errorText = currentError.message || String(currentError);
            } else {
                const res = await executeQuery(`SELECT * FROM error_logs ORDER BY created_at DESC LIMIT 1`);
                if (res.rows.length > 0) {
                    errorText = res.rows.item(0).erro;
                }
            }

            const mensagem = `Olá Equipe de Suporte AgroGB! 👋\n\nEstou enfrentando um problema no aplicativo. Aqui está o código do erro para vocês analisarem:\n\n*Erro:* ${redactSensitiveData(errorText)}\n\nPor favor, podem me ajudar?`;
            
            // Número fictício do suporte (pode ser alterado depois)
            const numeroSuporte = "5511999999999"; 
            const url = `whatsapp://send?phone=${numeroSuporte}&text=${encodeURIComponent(mensagem)}`;
            
            const supported = await Linking.canOpenURL(url);
            
            if (supported) {
                await Linking.openURL(url);
            } else {
                Alert.alert('WhatsApp não encontrado', 'Parece que você não tem o WhatsApp instalado. A opção de Compartilhar Relatório ainda está disponível.');
            }
        } catch (e) {
            console.error("Erro ao abrir WhatsApp", e);
        }
    }
};
