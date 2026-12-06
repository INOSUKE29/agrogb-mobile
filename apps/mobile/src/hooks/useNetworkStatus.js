import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

/**
 * Monitora conectividade real do dispositivo via NetInfo.
 * Retorna estado normalizado sem causar vazamento após desmontagem.
 */
export function useNetworkStatus(enabled = true) {
    const [networkState, setNetworkState] = useState({
        isOnline: true,
        isInternetReachable: true,
        connectionType: 'unknown',
    });

    useEffect(() => {
        if (!enabled) return undefined;
        let active = true;

        const applyState = (state) => {
            if (!active || !state) return;
            const connected = state.isConnected !== false;
            const reachable = state.isInternetReachable !== false;
            setNetworkState({
                isOnline: connected && reachable,
                isInternetReachable: reachable,
                connectionType: state.type || 'unknown',
            });
        };

        if (typeof NetInfo.fetch === 'function') {
            NetInfo.fetch().then(applyState).catch(() => {});
        }

        const unsubscribe =
            typeof NetInfo.addEventListener === 'function'
                ? NetInfo.addEventListener(applyState)
                : null;

        return () => {
            active = false;
            if (typeof unsubscribe === 'function') {
                unsubscribe();
            }
        };
    }, [enabled]);

    return networkState;
}

export default useNetworkStatus;
