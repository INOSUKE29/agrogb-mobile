export interface DadosClima {
    temperaturaAtual: number;
    temperaturaMinima: number;
    temperaturaMaxima: number;
    sensacaoTermica: number;
    umidadeRelativa: number;
    probabilidadeChuva: number; // 0-100
    volumeChuvaMmMagnitude: number; // em mm
    velocidadeVento: number; // km/h
    rajadasVento: number; // km/h
    indiceUV: number;
    nascerSol: string;
    porSol: string;
    descricao: string;
    icone: string;
}

export interface Recomendacao {
    tipo: 'AVISO' | 'ALERTA' | 'CRITICO' | 'PERIGO_GEADA' | 'RECOMENDADO';
    mensagem: string;
}

export interface AgronomicMetrics {
    et0: number; // Evapotranspiração (mm/dia)
    hmf: number; // Horas de Molhamento Foliar (horas)
    janelaPulverizacao: 'IDEAL' | 'RISCO' | 'PROIBIDO';
    janelaIrrigacao: 'IDEAL' | 'DESNECESSARIA' | 'SUSPENSA';
}

const CACHE_KEY = '@agrogb_weather_data_desktop';
const CACHE_EXPIRATION_MS = 30 * 60 * 1000; // 30 minutos

export const WeatherService = {
    // 1. Motor de Regras IA (Conforme solicitado)
    gerarRecomendacoesAgro: (dadosClima: DadosClima): Recomendacao[] => {
        const recomendacoes: Recomendacao[] = [];
        
        // Regra 1: Precipitação vs Irrigação
        if (dadosClima.probabilidadeChuva > 80 && dadosClima.volumeChuvaMmMagnitude > 5) {
            recomendacoes.push({
                tipo: 'AVISO',
                mensagem: `Previsão de chuva de ${dadosClima.probabilidadeChuva}% (${dadosClima.volumeChuvaMmMagnitude}mm). Suspenda a irrigação programada para evitar encharcamento do solo.`
            });
        }
        
        // Regra 2: Umidade e Deriva de Pulverização
        if (dadosClima.umidadeRelativa > 85) {
            recomendacoes.push({
                tipo: 'ALERTA',
                mensagem: 'Umidade relativa do ar muito alta. Evite pulverizações foliares agora para mitigar o risco de proliferação de fungos.'
            });
        }
        
        // Regra 3: Velocidade do Vento (Risco de Deriva)
        if (dadosClima.velocidadeVento > 20) {
            recomendacoes.push({
                tipo: 'CRITICO',
                mensagem: `Vento em ${dadosClima.velocidadeVento} km/h (Rajadas de ${dadosClima.rajadasVento} km/h). Risco crítico de deriva: suspenda a aplicação de defensivos imediatamente.`
            });
        }

        // Regra 4: Alertas Climáticos Extremos
        if (dadosClima.temperaturaMinima <= 4) {
            recomendacoes.push({
                tipo: 'PERIGO_GEADA',
                mensagem: `Atenção: Temperatura mínima prevista de ${dadosClima.temperaturaMinima}°C. Risco iminente de geada na lavoura!`
            });
        }
        
        // Se estiver tudo bem para pulverização
        if (dadosClima.velocidadeVento > 3 && dadosClima.velocidadeVento <= 10 && dadosClima.temperaturaAtual < 30 && dadosClima.umidadeRelativa > 50 && dadosClima.umidadeRelativa <= 85) {
            recomendacoes.push({
                tipo: 'RECOMENDADO',
                mensagem: 'Janela climática IDEAL para pulverização e aplicação foliar neste momento.'
            });
        }

        return recomendacoes;
    },

    // 2. Cálculos Agronômicos Base
    calcularMetricasAgronomicas: (dadosClima: DadosClima): AgronomicMetrics => {
        // Cálculo simplificado de ET0 (Mock para Penman-Monteith)
        // Usamos uma base empírica ligada à temperatura e vento
        const et0Base = (dadosClima.temperaturaMaxima * 0.2); 
        const et0 = Math.max(0, et0Base + (dadosClima.velocidadeVento * 0.05));

        // HMF: Estimativa baseada na umidade (se umidade > 90%, acumula molhamento)
        const hmf = dadosClima.umidadeRelativa >= 90 ? 4.5 : (dadosClima.umidadeRelativa > 80 ? 2 : 0);

        let janelaPulverizacao: 'IDEAL' | 'RISCO' | 'PROIBIDO' = 'IDEAL';
        if (dadosClima.velocidadeVento > 15 || dadosClima.temperaturaAtual > 32) janelaPulverizacao = 'RISCO';
        if (dadosClima.velocidadeVento > 20 || dadosClima.probabilidadeChuva > 80) janelaPulverizacao = 'PROIBIDO';

        let janelaIrrigacao: 'IDEAL' | 'DESNECESSARIA' | 'SUSPENSA' = 'IDEAL';
        if (dadosClima.probabilidadeChuva > 50) janelaIrrigacao = 'DESNECESSARIA';
        if (dadosClima.probabilidadeChuva > 80 && dadosClima.volumeChuvaMmMagnitude > 5) janelaIrrigacao = 'SUSPENSA';

        return {
            et0: Number(et0.toFixed(2)),
            hmf,
            janelaPulverizacao,
            janelaIrrigacao
        };
    },

    // 3. Geocodificação real (Open-Meteo, 100% gratuita, sem chave)
    geocodeCity: async (
        cidade?: string | null,
        estado?: string | null
    ): Promise<{ lat: number; lon: number } | null> => {
        const cleanCity = (cidade || '').trim();
        if (!cleanCity) return null;
        const cleanState = (estado || '').trim().toLowerCase();
        const geoKey = `@agrogb_geo_${cleanCity.toLowerCase()}_${cleanState}`;

        try {
            const cached = localStorage.getItem(geoKey);
            if (cached) {
                const parsed = JSON.parse(cached) as { lat: number; lon: number; timestamp: number };
                if (
                    Number.isFinite(parsed.lat) &&
                    Number.isFinite(parsed.lon) &&
                    Date.now() - parsed.timestamp < 7 * 24 * 60 * 60 * 1000
                ) {
                    return { lat: parsed.lat, lon: parsed.lon };
                }
            }
        } catch {
            // Segue para consulta online
        }

        try {
            const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=5&language=pt&format=json`;
            const resp = await fetch(url);
            if (!resp.ok) return null;
            const json = await resp.json() as {
                results?: Array<{ latitude: number; longitude: number; country_code?: string; admin1?: string }>;
            };
            const results = json.results || [];
            if (results.length === 0) return null;

            const brResults = results.filter((r) => (r.country_code || '').toUpperCase() === 'BR');
            const pool = brResults.length > 0 ? brResults : results;
            const best = cleanState
                ? pool.find((r) => (r.admin1 || '').toLowerCase().includes(cleanState)) || pool[0]
                : pool[0];

            if (!Number.isFinite(best.latitude) || !Number.isFinite(best.longitude)) return null;

            try {
                localStorage.setItem(
                    geoKey,
                    JSON.stringify({ lat: best.latitude, lon: best.longitude, timestamp: Date.now() })
                );
            } catch {
                // Cache opcional
            }
            return { lat: best.latitude, lon: best.longitude };
        } catch (error) {
            console.warn('Erro ao geocodificar cidade da fazenda:', error);
            return null;
        }
    },

    // 4. Clima hiperlocal real via Open-Meteo (cache 30 min por coordenada; nunca inventa dados para 0,0)
    fetchHyperlocalWeather: async (lat: number, lon: number): Promise<DadosClima | null> => {
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
            return null;
        }

        const coordCacheKey = `${CACHE_KEY}_${lat.toFixed(2)}_${lon.toFixed(2)}`;
        try {
            const cached = localStorage.getItem(coordCacheKey);
            if (cached) {
                const { data, timestamp } = JSON.parse(cached) as { data: DadosClima; timestamp: number };
                if (Date.now() - timestamp < CACHE_EXPIRATION_MS) {
                    return data;
                }
            }

            const url =
                `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
                `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,precipitation,weather_code` +
                `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
                `&timezone=auto`;

            const resp = await fetch(url);
            if (!resp.ok) return null;
            const json = await resp.json() as {
                current?: Record<string, number>;
                daily?: Record<string, Array<number | string>>;
            };
            const cur = json.current || {};
            const daily = json.daily || {};

            const realData: DadosClima = {
                temperaturaAtual: Number(cur.temperature_2m ?? 0),
                temperaturaMinima: Number(daily.temperature_2m_min?.[0] ?? cur.temperature_2m ?? 0),
                temperaturaMaxima: Number(daily.temperature_2m_max?.[0] ?? cur.temperature_2m ?? 0),
                sensacaoTermica: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
                umidadeRelativa: Number(cur.relative_humidity_2m ?? 0),
                probabilidadeChuva: Number(daily.precipitation_probability_max?.[0] ?? 0),
                volumeChuvaMmMagnitude: Number(cur.precipitation ?? 0),
                velocidadeVento: Number(cur.wind_speed_10m ?? 0),
                rajadasVento: Number(cur.wind_gusts_10m ?? cur.wind_speed_10m ?? 0),
                indiceUV: Number(daily.uv_index_max?.[0] ?? 0),
                nascerSol: String(daily.sunrise?.[0] ?? '').slice(11, 16) || '--:--',
                porSol: String(daily.sunset?.[0] ?? '').slice(11, 16) || '--:--',
                descricao: Number(cur.weather_code ?? 0) >= 61 ? 'Chuva' : Number(cur.weather_code ?? 0) >= 2 ? 'Parcialmente nublado' : 'Céu limpo',
                icone: Number(cur.weather_code ?? 0) >= 61 ? '10d' : Number(cur.weather_code ?? 0) >= 2 ? '02d' : '01d',
            };

            try {
                localStorage.setItem(coordCacheKey, JSON.stringify({ data: realData, timestamp: Date.now() }));
            } catch {
                // Cache opcional
            }

            return realData;
        } catch (error) {
            console.warn('Erro ao consultar clima real (Open-Meteo):', error);
            return null;
        }
    }
};
