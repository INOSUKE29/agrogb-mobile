import {
    SPRAY_WINDOW_STATUS,
    evaluateClimateAlerts,
    evaluateSprayWindow,
    resolveGeneralWeatherAlert,
} from '../src/services/ClimateThresholdService';

describe('ClimateThresholdService', () => {
    it('identifica alertas climáticos por limiar (geada, calor, chuva e vento)', () => {
        expect(evaluateClimateAlerts({ temp: 2 })[0].label).toBe('Alerta de Geada');
        expect(evaluateClimateAlerts({ temp: 36 })[0].label).toBe('Sol Muito Quente');
        expect(evaluateClimateAlerts({ temp: 22, rainChance: 80 })[0].label).toBe('Chuva Forte');
        expect(evaluateClimateAlerts({ temp: 22, windSpeed: 40 })[0].label).toBe('Vento Forte');
    });

    it('mantém paridade total de resolveGeneralWeatherAlert', () => {
        expect(resolveGeneralWeatherAlert({ temp: 24 })).toBe('Clima Estável');
        expect(resolveGeneralWeatherAlert(null, 2)).toBe('2 Alerta(s)');
        expect(resolveGeneralWeatherAlert(null, 0)).toBe('Sem previsão');
    });

    it('avalia janela de pulverização como IDEAL, ATENCAO e NAO_RECOMENDADO', () => {
        const ideal = evaluateSprayWindow({ temp: 22, windSpeed: 8, rainChance: 10, humidity: 65 });
        expect(ideal.status).toBe(SPRAY_WINDOW_STATUS.IDEAL);

        const caution = evaluateSprayWindow({ temp: 31, windSpeed: 18, rainChance: 10, humidity: 50 });
        expect(caution.status).toBe(SPRAY_WINDOW_STATUS.CAUTION);

        const blocked = evaluateSprayWindow({ temp: 28, windSpeed: 30, rainChance: 85, humidity: 60 });
        expect(blocked.status).toBe(SPRAY_WINDOW_STATUS.BLOCKED);
        expect(blocked.reasons.length).toBeGreaterThanOrEqual(2);
    });

    it('retorna SEM_DADOS quando não há telemetria climática disponível', () => {
        const res = evaluateSprayWindow(null);
        expect(res.status).toBe(SPRAY_WINDOW_STATUS.UNKNOWN);
    });
});
