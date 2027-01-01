// plantCount.js — Utilitário canônico para quantidade de plantas (Mobile)
// Nunca inventa nem estima valores por área sem explicação.

export const normalizePlantCount = (value) => {
    if (value === null || value === undefined || value === '') return 0;
    const parsed = parseInt(String(value).replace(/[^\d-]/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return parsed;
};

export const formatPlantCount = (value) => {
    const count = normalizePlantCount(value);
    if (count <= 0) return 'Não informado';
    return `${count.toLocaleString('pt-BR')} plantas`;
};

export default formatPlantCount;
