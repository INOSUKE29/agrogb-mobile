/**
 * ClimateThresholdService
 * Motor de regras por limiar climático (inspirado em Mycodo) para alertas
 * operacionais e avaliação de janela de pulverização/aplicação em campo.
 * 100% determinístico e funcional offline com os últimos dados climáticos em cache.
 */

export const DEFAULT_CLIMATE_THRESHOLDS = Object.freeze({
    frostTempC: 4,
    heatTempC: 34,
    rainAlertPct: 70,
    strongWindKmh: 35,
    sprayWindCautionKmh: 15,
    sprayWindBlockKmh: 25,
    sprayMinHumidityPct: 35,
    sprayMaxTempC: 30,
});

export const SPRAY_WINDOW_STATUS = Object.freeze({
    IDEAL: 'IDEAL',
    CAUTION: 'ATENCAO',
    BLOCKED: 'NAO_RECOMENDADO',
    UNKNOWN: 'SEM_DADOS',
});

/**
 * Avalia alertas climáticos ativos com base nos limiares configurados.
 */
export function evaluateClimateAlerts(weather, thresholds = DEFAULT_CLIMATE_THRESHOLDS) {
    const cfg = { ...DEFAULT_CLIMATE_THRESHOLDS, ...(thresholds || {}) };
    const alerts = [];

    if (Array.isArray(weather?.alerts)) {
        for (const item of weather.alerts) {
            const rawEvent = String(item?.event || '').trim();
            const lower = rawEvent.toLowerCase();
            if (lower.includes('geada') || lower.includes('frost')) {
                alerts.push({ code: 'FROST', severity: 'HIGH', label: 'Alerta de Geada' });
            } else if (lower.includes('calor') || lower.includes('heat') || lower.includes('sol')) {
                alerts.push({ code: 'HEAT', severity: 'HIGH', label: 'Sol Muito Quente' });
            } else if (lower.includes('chuva') || lower.includes('tempestade') || lower.includes('rain')) {
                alerts.push({ code: 'RAIN', severity: 'HIGH', label: 'Chuva Forte' });
            } else if (lower.includes('vento') || lower.includes('wind')) {
                alerts.push({ code: 'WIND', severity: 'HIGH', label: 'Vento Forte' });
            } else if (rawEvent) {
                alerts.push({ code: 'CUSTOM', severity: 'MEDIUM', label: rawEvent });
            }
        }
    }

    const temp = Number(weather?.temp);
    if (Number.isFinite(temp)) {
        if (temp <= cfg.frostTempC && !alerts.some((a) => a.code === 'FROST')) {
            alerts.push({ code: 'FROST', severity: 'HIGH', label: 'Alerta de Geada' });
        }
        if (temp >= cfg.heatTempC && !alerts.some((a) => a.code === 'HEAT')) {
            alerts.push({ code: 'HEAT', severity: 'HIGH', label: 'Sol Muito Quente' });
        }
    }

    const rain = Number(weather?.rainChance);
    if (Number.isFinite(rain) && rain >= cfg.rainAlertPct && !alerts.some((a) => a.code === 'RAIN')) {
        alerts.push({ code: 'RAIN', severity: 'HIGH', label: 'Chuva Forte' });
    }

    const wind = Number(weather?.windSpeed);
    if (Number.isFinite(wind) && wind >= cfg.strongWindKmh && !alerts.some((a) => a.code === 'WIND')) {
        alerts.push({ code: 'WIND', severity: 'HIGH', label: 'Vento Forte' });
    }

    return alerts;
}

/**
 * Resolve o rótulo principal exibido na pílula climática da Home
 * (100% compatível com resolveGeneralWeatherAlert legado).
 */
export function resolveGeneralWeatherAlert(weather, fallbackAlertCount = 0, thresholds = DEFAULT_CLIMATE_THRESHOLDS) {
    const activeAlerts = evaluateClimateAlerts(weather, thresholds);
    if (activeAlerts.length > 0) {
        return activeAlerts[0].label;
    }

    if (fallbackAlertCount > 0) return `${fallbackAlertCount} Alerta(s)`;
    const temp = Number(weather?.temp);
    if (Number.isFinite(temp)) return 'Clima Estável';
    return 'Sem previsão';
}

/**
 * Avalia se o momento atual é seguro para pulverização ou aplicação foliar
 * (defensivos, bioestimulantes, adubação foliar), prevenindo deriva e lavagem.
 */
export function evaluateSprayWindow(weather, thresholds = DEFAULT_CLIMATE_THRESHOLDS) {
    const cfg = { ...DEFAULT_CLIMATE_THRESHOLDS, ...(thresholds || {}) };
    const temp = Number(weather?.temp);
    const wind = Number(weather?.windSpeed);
    const rain = Number(weather?.rainChance);
    const humidity = Number(weather?.humidity);

    const hasAnyMetric =
        Number.isFinite(temp) ||
        Number.isFinite(wind) ||
        Number.isFinite(rain) ||
        Number.isFinite(humidity);

    if (!hasAnyMetric) {
        return {
            status: SPRAY_WINDOW_STATUS.UNKNOWN,
            label: 'Sem dados climáticos',
            reasons: ['Conecte-se à internet para avaliar a janela de aplicação.'],
        };
    }

    const blockReasons = [];
    const cautionReasons = [];

    if (Number.isFinite(rain) && rain >= cfg.rainAlertPct) {
        blockReasons.push(`Alta chance de chuva (${Math.round(rain)}%) — risco de lavagem.`);
    }
    if (Number.isFinite(wind) && wind >= cfg.sprayWindBlockKmh) {
        blockReasons.push(`Vento acima do limite (${Math.round(wind)} km/h) — risco de deriva.`);
    } else if (Number.isFinite(wind) && wind >= cfg.sprayWindCautionKmh) {
        cautionReasons.push(`Vento moderado (${Math.round(wind)} km/h) — redobre atenção com deriva.`);
    }
    if (Number.isFinite(temp) && temp >= cfg.heatTempC) {
        blockReasons.push(`Temperatura muito alta (${Math.round(temp)}°C) — alta evaporação.`);
    } else if (Number.isFinite(temp) && temp >= cfg.sprayMaxTempC) {
        cautionReasons.push(`Temperatura elevada (${Math.round(temp)}°C) — prefira início da manhã ou fim da tarde.`);
    }
    if (Number.isFinite(humidity) && humidity < cfg.sprayMinHumidityPct) {
        cautionReasons.push(`Umidade baixa (${Math.round(humidity)}%) — evaporação acelerada da calda.`);
    }

    if (blockReasons.length > 0) {
        return {
            status: SPRAY_WINDOW_STATUS.BLOCKED,
            label: 'Não recomendado aplicar agora',
            reasons: [...blockReasons, ...cautionReasons],
        };
    }

    if (cautionReasons.length > 0) {
        return {
            status: SPRAY_WINDOW_STATUS.CAUTION,
            label: 'Aplicar com atenção',
            reasons: cautionReasons,
        };
    }

    return {
        status: SPRAY_WINDOW_STATUS.IDEAL,
        label: 'Janela favorável para aplicação',
        reasons: ['Temperatura, vento e chuva dentro dos limites recomendados.'],
    };
}
