/**
 * Fachada de Repositórios de Banco Local (SQLite) do Mobile.
 * Permite migrar gradualmente as funções de src/database/database.js por domínio
 * sem quebrar nenhum import existente.
 */
export * from '../database';
