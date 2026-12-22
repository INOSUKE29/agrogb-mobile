/**
 * AgroGB Desktop Admin — Padrão Unificado de Formulários, Máscaras, Validações e Erros Amigáveis
 * Regras idênticas às do AgroGB Mobile e packages/shared.
 */

export const BR_UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
    'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
    'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export type AddressType = 'RURAL' | 'URBANO';

export const ADDRESS_TYPES: Record<AddressType, AddressType> = {
    RURAL: 'RURAL',
    URBANO: 'URBANO',
};

export interface AddressInput {
    tipoEndereco?: string;
    cidade?: string;
    uf?: string;
    cep?: string;
    propriedadeNome?: string;
    logradouro?: string;
    endereco?: string;
    numeroEndereco?: string;
    complemento?: string;
    bairroComunidade?: string;
    bairro?: string;
    referenciaRural?: string;
}

export function onlyDigits(value?: string | null): string {
    return String(value ?? '').replace(/\D/g, '');
}

export function normalizeUpperText(value?: string | null): string {
    return String(value ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();
}

export function formatUpperInput(value?: string | null): string {
    return String(value ?? '')
        .replace(/^\s+/, '')
        .replace(/\s{2,}/g, ' ')
        .toUpperCase();
}

export function normalizeEmail(value?: string | null): string {
    return String(value ?? '').trim().replace(/\s+/g, '').toLowerCase();
}

export function isValidEmail(value?: string | null): boolean {
    const email = normalizeEmail(value);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function maskCpf(value?: string | null): string {
    const digits = onlyDigits(value).slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function maskCnpj(value?: string | null): string {
    const digits = onlyDigits(value).slice(0, 14);
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
    if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
    if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

export function maskCpfCnpj(value?: string | null): string {
    const digits = onlyDigits(value).slice(0, 14);
    if (digits.length <= 11) {
        return maskCpf(digits);
    }
    return maskCnpj(digits);
}

export function isValidCpf(value?: string | null): boolean {
    const digits = onlyDigits(value);
    if (digits.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(digits)) return false;

    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += Number(digits[i]) * (10 - i);
    }
    let remainder = (sum * 10) % 11;
    if (remainder === 10) remainder = 0;
    if (remainder !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) {
        sum += Number(digits[i]) * (11 - i);
    }
    remainder = (sum * 10) % 11;
    if (remainder === 10) remainder = 0;
    return remainder === Number(digits[10]);
}

export function isValidCnpj(value?: string | null): boolean {
    const digits = onlyDigits(value);
    if (digits.length !== 14) return false;
    if (/^(\d)\1{13}$/.test(digits)) return false;

    const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

    let sum = 0;
    for (let i = 0; i < 12; i++) {
        sum += Number(digits[i]) * weights1[i];
    }
    let remainder = sum % 11;
    const digit1 = remainder < 2 ? 0 : 11 - remainder;
    if (digit1 !== Number(digits[12])) return false;

    sum = 0;
    for (let i = 0; i < 13; i++) {
        sum += Number(digits[i]) * weights2[i];
    }
    remainder = sum % 11;
    const digit2 = remainder < 2 ? 0 : 11 - remainder;
    return digit2 === Number(digits[13]);
}

export function isValidCpfCnpj(value?: string | null): boolean {
    const digits = onlyDigits(value);
    if (digits.length === 11) return isValidCpf(digits);
    if (digits.length === 14) return isValidCnpj(digits);
    return false;
}

export function maskPhone(value?: string | null): string {
    const digits = onlyDigits(value).slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function isValidPhone(value?: string | null): boolean {
    const digits = onlyDigits(value);
    if (digits.length !== 10 && digits.length !== 11) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    const ddd = Number(digits.slice(0, 2));
    if (ddd < 11 || ddd > 99) return false;
    return true;
}

export function maskCep(value?: string | null): string {
    const digits = onlyDigits(value).slice(0, 8);
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)}-${digits.slice(5, 8)}`;
}

export function isValidCep(value?: string | null): boolean {
    const digits = onlyDigits(value);
    if (digits.length !== 8) return false;
    if (/^(\d)\1{7}$/.test(digits)) return false;
    return true;
}

export function formatUfInput(value?: string | null): string {
    return String(value ?? '')
        .replace(/[^a-zA-Z]/g, '')
        .slice(0, 2)
        .toUpperCase();
}

export function isValidUf(value?: string | null): boolean {
    const normalized = formatUfInput(value);
    return normalized.length === 2 && (BR_UFS as readonly string[]).includes(normalized);
}

export function splitLegacyCityUf(value?: string | null): { cidade: string; uf: string } {
    const raw = normalizeUpperText(value);
    if (!raw) return { cidade: '', uf: '' };

    const match = raw.match(/^(.+?)\s*[-/,]\s*([A-Z]{2})$/);
    if (match) {
        return {
            cidade: normalizeUpperText(match[1]),
            uf: formatUfInput(match[2]),
        };
    }

    return { cidade: raw, uf: '' };
}

export function validateCityAndUf(cidade?: string | null, uf?: string | null) {
    const errors: Record<string, string> = {};
    const cleanCity = normalizeUpperText(cidade);
    const cleanUf = formatUfInput(uf);

    if (!cleanCity || cleanCity.length < 2) {
        errors.cidade = 'Informe o nome da cidade.';
    }
    if (!isValidUf(cleanUf)) {
        errors.uf = 'Informe uma UF válida com 2 letras (ex.: MG, SP).';
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
        cidade: cleanCity,
        uf: cleanUf,
    };
}

export const CONFEA_PUBLIC_SEARCH_URL = 'https://consultaprofissional.confea.org.br/';
export const ACTIVE_CREA_STATUSES = ['SELF_DECLARED', 'VERIFIED'] as const;

export function isActiveAgronomistStatus(creaStatus?: string | null): boolean {
    return (ACTIVE_CREA_STATUSES as readonly string[]).includes(
        String(creaStatus || '').toUpperCase().trim()
    );
}

export function formatCreaNumber(value?: string | null): string {
    let raw = String(value ?? '')
        .trim()
        .toUpperCase()
        .replace(/^(CREA|RNP)[\s:/-]*/i, '');

    const prefixUf = raw.match(/^([A-Z]{2})[\s/-]+([0-9].*)$/);
    if (prefixUf && (BR_UFS as readonly string[]).includes(prefixUf[1])) {
        raw = prefixUf[2];
    }

    return raw
        .replace(/\//g, '-')
        .replace(/[^A-Z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);
}

export function isValidCreaNumber(value?: string | null): boolean {
    const clean = formatCreaNumber(value);
    if (clean.length < 4 || clean.length > 20) return false;
    const digits = onlyDigits(clean);
    if (digits.length < 4 || digits.length > 12) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    return /^\d{4,12}(-[DPVSA])?$/.test(clean);
}

export function getCreaTransparencyBadge(
    creaStatus?: string | null,
    creaNumero?: string | null,
    creaUf?: string | null
) {
    const status = String(creaStatus || 'PENDING').toUpperCase().trim();
    const formattedCode =
        creaNumero && creaUf ? `CREA-${formatUfInput(creaUf)} ${formatCreaNumber(creaNumero)}` : 'CREA não informado';

    if (status === 'VERIFIED') {
        return {
            badgeLabel: 'CREA Conferido',
            disclaimer: `${formattedCode} — Registro conferido administrativamente.`,
            publicLookupUrl: CONFEA_PUBLIC_SEARCH_URL,
            isActiveAgronomist: true,
        };
    }

    if (status === 'SELF_DECLARED') {
        return {
            badgeLabel: 'CREA Autodeclarado',
            disclaimer: `${formattedCode} — Registro autodeclarado sob responsabilidade exclusiva do profissional.`,
            publicLookupUrl: CONFEA_PUBLIC_SEARCH_URL,
            isActiveAgronomist: true,
        };
    }

    return {
        badgeLabel: status === 'REJECTED' ? 'CREA Recusado' : 'CREA Pendente',
        disclaimer: 'Perfil agrônomo ainda não habilitado para atendimento.',
        publicLookupUrl: CONFEA_PUBLIC_SEARCH_URL,
        isActiveAgronomist: false,
    };
}

export function splitLegacyCrea(value?: string | null): { creaNumero: string; creaUf: string } {
    const raw = normalizeUpperText(value).replace(/^CREA[\s:-]*/i, '');
    if (!raw) return { creaNumero: '', creaUf: '' };

    const match = raw.match(/^([A-Z0-9-]+)\s*[/\- ]\s*([A-Z]{2})$/);
    if (match && isValidUf(match[2])) {
        return {
            creaNumero: formatCreaNumber(match[1]),
            creaUf: formatUfInput(match[2]),
        };
    }

    return { creaNumero: formatCreaNumber(raw), creaUf: '' };
}

export function validateCrea(creaNumero?: string | null, creaUf?: string | null) {
    const errors: Record<string, string> = {};
    const cleanNumber = formatCreaNumber(creaNumero);
    const cleanUf = formatUfInput(creaUf);

    if (!isValidCreaNumber(cleanNumber)) {
        errors.creaNumero = 'Informe o número do registro CREA (mínimo 4 caracteres).';
    }
    if (!isValidUf(cleanUf)) {
        errors.creaUf = 'Informe a UF do CREA com 2 letras (ex.: MG, SP).';
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
        creaNumero: cleanNumber,
        creaUf: cleanUf,
        creaFormatado: cleanNumber && cleanUf ? `${cleanNumber}/${cleanUf}` : cleanNumber,
    };
}

export function validateAddress(address: AddressInput = {}) {
    const errors: Record<string, string> = {};
    const tipoEndereco: AddressType =
        normalizeUpperText(address.tipoEndereco || ADDRESS_TYPES.RURAL) === ADDRESS_TYPES.URBANO
            ? ADDRESS_TYPES.URBANO
            : ADDRESS_TYPES.RURAL;

    const cityCheck = validateCityAndUf(address.cidade, address.uf);
    Object.assign(errors, cityCheck.errors);

    const cleanCep = maskCep(address.cep || '');
    const cepDigits = onlyDigits(cleanCep);

    if (tipoEndereco === ADDRESS_TYPES.URBANO) {
        const logradouro = normalizeUpperText(address.logradouro || address.endereco || '');
        const bairro = normalizeUpperText(address.bairroComunidade || address.bairro || '');

        if (!logradouro || logradouro.length < 3) {
            errors.logradouro = 'Informe a rua ou avenida.';
        }
        if (!bairro || bairro.length < 2) {
            errors.bairroComunidade = 'Informe o bairro.';
        }
        if (!isValidCep(cleanCep)) {
            errors.cep = 'Informe um CEP válido no formato 00000-000.';
        }
    } else {
        const propriedadeNome = normalizeUpperText(address.propriedadeNome || '');
        const referenciaRural = normalizeUpperText(address.referenciaRural || '');
        const bairroRural = normalizeUpperText(address.bairroComunidade || '');

        if (!propriedadeNome && !referenciaRural && !bairroRural) {
            errors.referenciaRural = 'Informe o nome da propriedade, bairro rural ou referência de acesso.';
        }
        if (cepDigits.length > 0 && !isValidCep(cleanCep)) {
            errors.cep = 'CEP inválido. Use o formato 00000-000 ou deixe em branco.';
        }
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

export function buildNormalizedAddress(address: AddressInput = {}) {
    const tipoEndereco: AddressType =
        normalizeUpperText(address.tipoEndereco || ADDRESS_TYPES.RURAL) === ADDRESS_TYPES.URBANO
            ? ADDRESS_TYPES.URBANO
            : ADDRESS_TYPES.RURAL;

    const cidade = normalizeUpperText(address.cidade || '');
    const uf = formatUfInput(address.uf || '');
    const cep = onlyDigits(address.cep || '').length > 0 ? maskCep(address.cep) : '';
    const propriedadeNome = normalizeUpperText(address.propriedadeNome || '');
    const logradouro = normalizeUpperText(address.logradouro || address.endereco || '');
    const numeroEndereco = normalizeUpperText(address.numeroEndereco || '');
    const complemento = normalizeUpperText(address.complemento || '');
    const bairroComunidade = normalizeUpperText(address.bairroComunidade || '');
    const referenciaRural = normalizeUpperText(address.referenciaRural || '');

    const parts: string[] = [];
    if (tipoEndereco === ADDRESS_TYPES.RURAL) {
        if (propriedadeNome) parts.push(propriedadeNome);
        if (bairroComunidade) parts.push(`COMUNIDADE/BAIRRO ${bairroComunidade}`);
        if (referenciaRural) parts.push(referenciaRural);
    } else {
        if (logradouro) parts.push(numeroEndereco ? `${logradouro}, ${numeroEndereco}` : logradouro);
        if (complemento) parts.push(complemento);
        if (bairroComunidade) parts.push(bairroComunidade);
    }

    if (cidade && uf) {
        parts.push(`${cidade}/${uf}`);
    } else if (cidade) {
        parts.push(cidade);
    }
    if (cep) parts.push(`CEP ${cep}`);

    return {
        tipo_endereco: tipoEndereco,
        cidade,
        uf,
        cep,
        propriedade_nome: propriedadeNome,
        endereco: parts.join(' - '),
        numero_endereco: tipoEndereco === ADDRESS_TYPES.URBANO ? numeroEndereco : '',
        complemento: tipoEndereco === ADDRESS_TYPES.URBANO ? complemento : '',
        bairro_comunidade: bairroComunidade,
        referencia_rural: tipoEndereco === ADDRESS_TYPES.RURAL ? referenciaRural : '',
    };
}

export function translateFriendlyError(error: unknown): string {
    const raw =
        typeof error === 'string'
            ? error
            : (error as { message?: string; error_description?: string; details?: string })?.message ||
              (error as { error_description?: string })?.error_description ||
              (error as { details?: string })?.details ||
              '';
    const msg = String(raw).toLowerCase();

    if (!msg) {
        return 'Não foi possível concluir a operação agora. Tente novamente em instantes.';
    }

    if (
        msg.includes('row-level security') ||
        msg.includes('new row violates') ||
        msg.includes('42501') ||
        msg.includes('permission denied')
    ) {
        return 'Não foi possível confirmar sua permissão de acesso para salvar o perfil. Faça login novamente e tente de novo.';
    }

    if (
        msg.includes('jwt') ||
        msg.includes('session') ||
        msg.includes('sessão expirada') ||
        msg.includes('not authenticated') ||
        msg.includes('refresh token')
    ) {
        return 'Sua sessão expirou por segurança. Entre novamente com seu e-mail e senha para continuar.';
    }

    if (msg.includes('user already registered') || msg.includes('already exists') || msg.includes('already registered')) {
        return 'Este e-mail já está cadastrado. Faça login ou recupere sua senha.';
    }

    if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
        return 'E-mail ou senha inválidos. Confira os dados e tente novamente.';
    }

    if (msg.includes('email not confirmed')) {
        return 'Confirme seu e-mail pelo link enviado antes de acessar sua conta.';
    }

    if (
        msg.includes('network request failed') ||
        msg.includes('failed to fetch') ||
        msg.includes('network error') ||
        msg.includes('offline')
    ) {
        return 'Sem conexão no momento. Tente novamente assim que a internet voltar.';
    }

    if (msg.includes('rate limit') || msg.includes('too many requests')) {
        return 'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.';
    }

    if (msg.includes('password should contain') || msg.includes('weak password')) {
        return 'A senha precisa ter pelo menos 8 caracteres, incluindo letra maiúscula, minúscula e número.';
    }

    if (msg.includes('violates check constraint') || msg.includes('23514')) {
        return 'Algum campo informado está fora do padrão esperado. Revise os dados e tente novamente.';
    }

    if (msg.includes('duplicate key') || msg.includes('23505')) {
        return 'Já existe um cadastro com esses dados. Verifique e tente novamente.';
    }

    return 'Não foi possível concluir a operação agora. Revise os dados informados ou tente novamente em instantes.';
}
