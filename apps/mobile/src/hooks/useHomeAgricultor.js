import { useCallback, useEffect, useRef, useState } from 'react';
import { InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';

import { executeQuery, getDashboardStats } from '../database/database';
import { SyncWorker } from '../services/SyncWorker';
import { PermissionService } from '../services/PermissionService';
import {
    evaluateSprayWindow,
    resolveGeneralWeatherAlert,
} from '../services/ClimateThresholdService';

export { resolveGeneralWeatherAlert };

export function getInitials(name) {
    const parts = String(name || 'BP')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return 'BP';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function useHomeAgricultor({ user, role, weather }) {
    const canViewFinancial = PermissionService.isFinancialVisible(role);
    const normalizedRole = PermissionService.normalizeRole(role);
    const showSyncQueueToUser = normalizedRole === 'ADMIN';
    const isMountedRef = useRef(true);

    const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'empty' | 'error'
    const [errorMessage, setErrorMessage] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [isOnline, setIsOnline] = useState(true);
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [farmName, setFarmName] = useState('');

    const [stats, setStats] = useState({
        saldo: 0,
        colheitaHoje: 0,
        vendasHoje: 0,
        plantioAtivo: 0,
        pendentes: 0,
        alertasPendentes: 0,
    });

    useEffect(() => {
        isMountedRef.current = true;
        const unsubscribe = NetInfo.addEventListener((netState) => {
            if (isMountedRef.current) {
                setIsOnline(netState?.isConnected !== false);
            }
        });

        return () => {
            isMountedRef.current = false;
            unsubscribe?.();
        };
    }, []);

    const loadDashboardData = useCallback(async ({ isPullRefresh = false } = {}) => {
        if (!isMountedRef.current) return;

        if (isPullRefresh) {
            setRefreshing(true);
        } else {
            setStatus((prev) => (prev === 'success' ? prev : 'loading'));
        }
        setErrorMessage('');

        try {
            const [netState, dashboardStats] = await Promise.all([
                NetInfo.fetch(),
                getDashboardStats(),
            ]);

            if (!isMountedRef.current) return;

            setIsOnline(netState?.isConnected !== false);

            const normalizedStats = {
                saldo: canViewFinancial ? Number(dashboardStats?.saldo || 0) : 0,
                colheitaHoje: Number(dashboardStats?.colheitaHoje || 0),
                vendasHoje: canViewFinancial ? Number(dashboardStats?.vendasHoje || 0) : 0,
                plantioAtivo: Number(dashboardStats?.plantioAtivo || 0),
                pendentes: Number(dashboardStats?.pendentes || 0),
                alertasPendentes: Number(dashboardStats?.alertasPendentes || 0),
            };
            setStats(normalizedStats);

            try {
                const outboxRes = await executeQuery(
                    "SELECT COUNT(*) as total FROM sync_outbox WHERE status = 'PENDENTE'",
                    [],
                    { skipAudit: true }
                );
                if (isMountedRef.current && outboxRes?.rows?.length > 0) {
                    setPendingSyncCount(Number(outboxRes.rows.item(0).total || 0));
                }
            } catch (outboxErr) {
                console.warn('[HomeAgricultorScreen] Falha ao ler pendências locais:', outboxErr?.message || outboxErr);
            }

            try {
                const farmRes = await executeQuery(
                    'SELECT nome FROM farms WHERE is_deleted IS NULL OR is_deleted = 0 ORDER BY rowid ASC LIMIT 1'
                );
                if (!isMountedRef.current) return;
                if (farmRes?.rows?.length > 0 && farmRes.rows.item(0)?.nome) {
                    setFarmName(farmRes.rows.item(0).nome);
                } else {
                    const settingsRes = await executeQuery(
                        'SELECT fazenda_nome FROM app_settings WHERE id = 1 LIMIT 1'
                    );
                    if (isMountedRef.current) {
                        setFarmName(
                            settingsRes?.rows?.length > 0 ? settingsRes.rows.item(0)?.fazenda_nome || '' : ''
                        );
                    }
                }
            } catch (farmErr) {
                console.warn('[HomeAgricultorScreen] Falha ao ler propriedade:', farmErr?.message || farmErr);
            }

            if (!isMountedRef.current) return;

            const hasOperationalData =
                normalizedStats.plantioAtivo > 0 ||
                normalizedStats.colheitaHoje > 0 ||
                normalizedStats.pendentes > 0 ||
                (canViewFinancial && (normalizedStats.vendasHoje > 0 || normalizedStats.saldo !== 0));

            setStatus(hasOperationalData ? 'success' : 'empty');

            if (isPullRefresh && netState?.isConnected !== false) {
                SyncWorker.run().catch((syncErr) => {
                    console.warn('[HomeAgricultorScreen] Falha ao acionar sincronização:', syncErr?.message || syncErr);
                });
            }
        } catch (err) {
            console.error('[HomeAgricultorScreen] Erro ao carregar resumo:', err?.message || err);
            if (isMountedRef.current) {
                setErrorMessage(
                    'Não foi possível carregar o resumo do campo agora. Toque em "Tentar novamente" para atualizar.'
                );
                setStatus('error');
            }
        } finally {
            if (isMountedRef.current) {
                setRefreshing(false);
            }
        }
    }, [canViewFinancial]);

    useFocusEffect(
        useCallback(() => {
            const task = InteractionManager.runAfterInteractions(() => {
                loadDashboardData();
            });
            return () => task.cancel();
        }, [loadDashboardData])
    );

    const producerName = user?.nome || user?.name || 'Produtor';
    const upperRole = String(role || '').trim().toUpperCase();
    const roleLabel =
        upperRole === 'AGRONOMO' || upperRole === 'AGRÔNOMO'
            ? 'Agrônomo'
            : upperRole === 'STAFF'
            ? 'Equipe'
            : upperRole === 'ADMIN'
            ? 'Administrador'
            : 'Produtor';

    const hasWeatherData =
        Boolean(weather) &&
        weather.temp !== undefined &&
        weather.temp !== null &&
        Number.isFinite(Number(weather.temp));
    const tempValue = hasWeatherData ? `${Math.round(Number(weather.temp))}°C` : '--°C';
    const weatherCondition = hasWeatherData
        ? (weather.description || weather.condition || 'Clima de campo')
        : isOnline
        ? 'Ative o GPS para ver o clima'
        : 'Clima indisponível offline';
    const rainChance =
        hasWeatherData && weather?.rainChance !== undefined && weather?.rainChance !== null
            ? `${Math.round(Number(weather.rainChance))}%`
            : hasWeatherData && weather?.humidity !== undefined && weather?.humidity !== null
            ? `${Math.round(Number(weather.humidity))}%`
            : '--%';
    const windSpeed =
        hasWeatherData && weather?.windSpeed !== undefined && weather?.windSpeed !== null
            ? `${Math.round(Number(weather.windSpeed))} km/h`
            : '-- km/h';
    const primaryWeatherAlert = resolveGeneralWeatherAlert(weather, stats.alertasPendentes);
    const sprayWindow = evaluateSprayWindow(weather);

    const pendingBannerText =
        showSyncQueueToUser && pendingSyncCount > 0
            ? `${pendingSyncCount} ${pendingSyncCount === 1 ? 'registro aguardando conexão' : 'registros aguardando conexão'}`
            : 'Seus dados ficam salvos com segurança no aparelho';

    return {
        canViewFinancial,
        showSyncQueueToUser,
        status,
        errorMessage,
        refreshing,
        isOnline,
        pendingSyncCount,
        farmName,
        stats,
        producerName,
        roleLabel,
        tempValue,
        weatherCondition,
        rainChance,
        windSpeed,
        primaryWeatherAlert,
        sprayWindow,
        pendingBannerText,
        loadDashboardData,
    };
}

export default useHomeAgricultor;
