export type AgroRole = 'ADMIN' | 'AGRONOMO' | 'AGRICULTOR' | 'CLIENTE' | 'PRODUTOR' | 'STAFF';
export type DomainModule = 'BIOESTIMULANTES' | 'NUTRICAO_MINERAL' | 'SAUDE_ANIMAL';

export declare const ROLES: Readonly<{
  ADMIN: 'ADMIN';
  AGRONOMO: 'AGRONOMO';
  AGRICULTOR: 'AGRICULTOR';
  CLIENTE: 'CLIENTE';
  PRODUTOR: 'PRODUTOR';
  STAFF: 'STAFF';
}>;

export declare const PRODUCER_ROLES: readonly AgroRole[];

export declare const DOMAIN_MODULES: Readonly<{
  BIOESTIMULANTES: 'BIOESTIMULANTES';
  NUTRICAO_MINERAL: 'NUTRICAO_MINERAL';
  SAUDE_ANIMAL: 'SAUDE_ANIMAL';
}>;

export declare const TABLE_NAMES: Readonly<Record<string, string>>;
export declare const SYNC_PULL_TABLES: readonly string[];
export declare const FINANCIAL_RESTRICTED_TABLES: readonly string[];
export declare const BOOLEAN_IS_DELETED_TABLES: readonly string[];

export declare function normalizeRole(role?: string | null): string;
export declare function isProducerRole(role?: string | null): boolean;
export declare function isAgronomoRole(role?: string | null): boolean;
export declare function isFinancialTable(tableName?: string | null): boolean;

export interface SyncableRecord {
  uuid: string;
  user_id?: string;
  usuario_id?: string;
  organization_id?: string;
  last_updated?: string;
  is_deleted?: number | boolean;
  sync_status?: number;
}
