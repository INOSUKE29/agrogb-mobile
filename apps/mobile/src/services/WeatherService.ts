import AsyncStorage from '@react-native-async-storage/async-storage';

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
    et0: number; // ET0 Estimada — Evapotranspiração aproximada (mm/dia)
    et0IsEstimated: boolean;
    et0Label: string;
    hmf: number; // Horas de Molhamento Foliar (horas)
    janelaPulverizacao: 'IDEAL' | 'RISCO' | 'PROIBIDO';
    janelaIrrigacao: 'IDEAL' | 'DESNECESSARIA' | 'SUSPENSA';
}

const CACHE_KEY = '@agrogb_weather_data';
const CACHE_EXPIRATION_MS = 30 * 60 * 1000; // 30 minutos
const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
const FETCH_TIMEOUT_MS = 10000;

const mapWmoCode = (code: number): { descricao: string; icone: string } => {
    if (code === 0) return { descricao: 'Céu Limpo', icone: '01d' };
    if (code >= 1 && code <= 3) return { descricao: 'Parcialmente Nublado', icone: '02d' };
    if (code === 45 || code === 48) return { descricao: 'Neblina', icone: '03d' };
    if (code >= 51 && code <= 67) return { descricao: 'Chuva Leve/Moderada', icone: '09d' };
    if (code >= 71 && code <= 77) return { descricao: 'Geada / Neve', icone: '13d' };
    if (code >= 80 && code <= 82) return { descricao: 'Pancadas de Chuva', icone: '10d' };
    if (code >= 95) return { descricao: 'Tempestade Elétrica', icone: '11d' };
    return { descricao: 'Céu Limpo', icone: '01d' };
};

const formatSunTime = (isoStr?: string, fallback = '--:--'): string => {
    if (!isoStr || typeof isoStr !== 'string') return fallback;
    const parts = isoStr.split('T');
    return parts[1] ? parts[1].slice(0, 5) : fallback;
};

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
            et0IsEstimated: true,
            et0Label: 'ET0 Estimada (aproximação empírica)',
            hmf,
            janelaPulverizacao,
            janelaIrrigacao
        };
    },

    // 3. Cache Local (30 minutos) e Fetch Real Open-Meteo (gratuito, sem API key)
    fetchHyperlocalWeather: async (lat: number, lon: number): Promise<DadosClima> => {
        let staleCachedData: DadosClima | null = null;
        try {
            const cached = await AsyncStorage.getItem(CACHE_KEY);
            if (cached) {
                const { data, timestamp } = JSON.parse(cached);
                if (data) {
                    staleCachedData = data as DadosClima;
                    if (Date.now() - timestamp < CACHE_EXPIRATION_MS) {
                        return data as DadosClima;
                    }
                }
            }

            const safeLat = Number.isFinite(lat) ? lat : -23.5505;
            const safeLon = Number.isFinite(lon) ? lon : -46.6333;
            const endpoint =
                `${OPEN_METEO_URL}?latitude=${safeLat}&longitude=${safeLon}` +
                `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m` +
                `&hourly=precipitation_probability,uv_index` +
                `&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max` +
                `&timezone=auto&forecast_days=3`;

            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;

            let response: Response;
            try {
                response = await fetch(
                    endpoint,
                    controller ? { signal: controller.signal } : undefined
                );
            } finally {
                if (timer) clearTimeout(timer);
            }

            if (!response.ok) {
                throw new Error(`Open-Meteo HTTP ${response.status}`);
            }

            const json = await response.json();
            const current = json?.current || {};
            const daily = json?.daily || {};
            const hourly = json?.hourly || {};
            const hourIdx = Math.min(new Date().getHours(), (hourly.precipitation_probability?.length || 1) - 1);
            const wmo = mapWmoCode(Number(current.weather_code ?? 0));

            const tempAtual = Math.round(Number(current.temperature_2m ?? 0));
            const dadosClima: DadosClima = {
                temperaturaAtual: tempAtual,
                temperaturaMinima: Math.round(Number(daily.temperature_2m_min?.[0] ?? tempAtual)),
                temperaturaMaxima: Math.round(Number(daily.temperature_2m_max?.[0] ?? tempAtual)),
                sensacaoTermica: Math.round(Number(current.apparent_temperature ?? tempAtual)),
                umidadeRelativa: Math.round(Number(current.relative_humidity_2m ?? 50)),
                probabilidadeChuva: Math.round(
                    Number(hourly.precipitation_probability?.[hourIdx] ?? daily.precipitation_probability_max?.[0] ?? 0)
                ),
                volumeChuvaMmMagnitude: Number(Number(daily.precipitation_sum?.[0] ?? current.precipitation ?? 0).toFixed(1)),
                velocidadeVento: Math.round(Number(current.wind_speed_10m ?? 0)),
                rajadasVento: Math.round(Number(current.wind_gusts_10m ?? current.wind_speed_10m ?? 0)),
                indiceUV: Number(Number(hourly.uv_index?.[hourIdx] ?? 0).toFixed(1)),
                nascerSol: formatSunTime(daily.sunrise?.[0], '06:00'),
                porSol: formatSunTime(daily.sunset?.[0], '18:00'),
                descricao: wmo.descricao,
                icone: wmo.icone,
            };

            await AsyncStorage.setItem(
                CACHE_KEY,
                JSON.stringify({ data: dadosClima, timestamp: Date.now() })
            ).catch(() => {});

            return dadosClima;
        } catch (error) {
            if (staleCachedData) {
                return staleCachedData;
            }
            console.error('Erro no serviço agrometeorológico:', error);
            throw error;
        }
    }
};
