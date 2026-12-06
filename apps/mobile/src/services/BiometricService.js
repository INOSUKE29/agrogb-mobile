import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

export const BIOMETRIC_LOCK_ENABLED_KEY = 'agrogb_biometric_lock_enabled';
export const BIOMETRIC_CREDENTIALS_KEY = 'agrogb_biometric_credentials';

export const BiometricService = {
    /**
     * Verifica se o aparelho possui hardware biométrico e biometria cadastrada.
     */
    isHardwareAvailable: async () => {
        if (Platform.OS === 'web') {
            return { available: false, biometryTypes: [] };
        }
        try {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            if (!hasHardware) {
                return { available: false, biometryTypes: [] };
            }
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            if (!isEnrolled) {
                return { available: false, biometryTypes: [] };
            }
            const biometryTypes =
                typeof LocalAuthentication.supportedAuthenticationTypesAsync === 'function'
                    ? await LocalAuthentication.supportedAuthenticationTypesAsync()
                    : [];
            return { available: true, biometryTypes: Array.isArray(biometryTypes) ? biometryTypes : [] };
        } catch {
            return { available: false, biometryTypes: [] };
        }
    },

    /**
     * Indica se o bloqueio biométrico está ativado para a sessão atual.
     */
    isBiometricEnabled: async () => {
        if (Platform.OS === 'web') return false;
        try {
            const flag = await SecureStore.getItemAsync(BIOMETRIC_LOCK_ENABLED_KEY);
            return flag === 'true';
        } catch {
            return false;
        }
    },

    /**
     * Ativa ou desativa o bloqueio biométrico local.
     */
    setBiometricEnabled: async (enabled) => {
        if (Platform.OS === 'web') return false;
        try {
            if (enabled) {
                await SecureStore.setItemAsync(BIOMETRIC_LOCK_ENABLED_KEY, 'true');
            } else {
                await SecureStore.deleteItemAsync(BIOMETRIC_LOCK_ENABLED_KEY).catch(() => {});
            }
            return true;
        } catch {
            return false;
        }
    },

    /**
     * Dispara o prompt nativo de biometria / credencial do aparelho.
     */
    authenticate: async (options = {}) => {
        if (Platform.OS === 'web') {
            return { success: false, error: 'Biometria indisponível na versão Web.' };
        }
        try {
            const hardware = await BiometricService.isHardwareAvailable();
            if (!hardware.available) {
                return {
                    success: false,
                    error: 'Biometria não configurada neste aparelho.',
                };
            }

            const result = await LocalAuthentication.authenticateAsync({
                promptMessage: options.promptMessage || 'Desbloqueie o AgroGB',
                cancelLabel: options.cancelLabel || 'Cancelar',
                fallbackLabel: options.fallbackLabel || 'Usar senha do aparelho',
                disableDeviceFallback: options.disableDeviceFallback ?? false,
            });

            if (result?.success) {
                return { success: true };
            }

            return {
                success: false,
                error: result?.error === 'user_cancel'
                    ? 'Autenticação cancelada. Toque novamente para desbloquear.'
                    : 'Não foi possível validar sua biometria. Tente novamente.',
            };
        } catch {
            return {
                success: false,
                error: 'Erro ao acionar a biometria do aparelho.',
            };
        }
    },

    /**
     * Remove flags e credenciais biométricas ao encerrar sessão ou trocar de conta.
     */
    clearBiometricData: async () => {
        if (Platform.OS === 'web') return;
        await Promise.all([
            SecureStore.deleteItemAsync(BIOMETRIC_LOCK_ENABLED_KEY).catch(() => {}),
            SecureStore.deleteItemAsync(BIOMETRIC_CREDENTIALS_KEY).catch(() => {}),
        ]);
    },
};

export default BiometricService;
