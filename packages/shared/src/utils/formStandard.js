/**
 * AgroGB — Padrão Unificado de Formulários, Máscaras, Validações e Erros Amigáveis
 * Compartilhado entre Mobile (React Native), Desktop Admin (React/Vite) e packages/shared.
 */

export const BR_UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
    'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
    'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

export const ADDRESS_TYPES = {
    RURAL: 'RURAL',
    URBANO: 'URBANO',
};

export const INITIAL_CROPS_SCOPE = ['MORANGO', 'FLORES'];

export const SIMPLE_WEATHER_ALERTS = ['GEADA', 'SOL MUITO QUENTE', 'CHUVA FORTE', 'VENTO'];

/**
 * Remove todos os caracteres não numéricos.
 */
export function onlyDigits(value) {
    return String(value ?? '').replace(/\D/g, '');
}

/**
 * Normaliza texto para MAIÚSCULAS, removendo espaços extras nas bordas e duplicados internos.
 * Uso recomendado em onBlur, onSubmit e antes de persistir.
 */
export function normalizeUpperText(value) {
    return String(value ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();
}

/**
 * Formata texto em tempo real durante digitação em MAIÚSCULAS sem espaços duplicados,
 * preservando um espaço simples no final enquanto o usuário digita entre palavras.
 */
export function formatUpperInput(value) {
    return String(value ?? '')
        .replace(/^\s+/, '')
        .replace(/\s{2,}/g, ' ')
        .toUpperCase();
}

/**
 * Normaliza e-mail (minúsculas, sem espaços).
 */
export function normalizeEmail(value) {
    return String(value ?? '').trim().replace(/\s+/g, '').toLowerCase();
}

/**
 * Valida formato de e-mail.
 */
export function isValidEmail(value) {
    const email = normalizeEmail(value);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Máscara de CPF: 000.000.000-00
 */
export function maskCpf(value) {
    const digits = onlyDigits(value).slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

/**
 * Máscara de CNPJ: 00.000.000/0000-00
 */
export function maskCnpj(value) {
    const digits = onlyDigits(value).slice(0, 14);
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
    if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
    if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

/**
 * Máscara automática CPF (até 11 dígitos) ou CNPJ (12 a 14 dígitos).
 */
export function maskCpfCnpj(value) {
    const digits = onlyDigits(value).slice(0, 14);
    if (digits.length <= 11) {
        return maskCpf(digits);
    }
    return maskCnpj(digits);
}

/**
 * Valida CPF com dígitos verificadores e bloqueia sequências repetidas inválidas.
 */
export function isValidCpf(value) {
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

/**
 * Valida CNPJ com dígitos verificadores e bloqueia sequências repetidas inválidas.
 */
export function isValidCnpj(value) {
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

/**
 * Valida CPF (11 dígitos) ou CNPJ (14 dígitos).
 */
export function isValidCpfCnpj(value) {
    const digits = onlyDigits(value);
    if (digits.length === 11) return isValidCpf(digits);
    if (digits.length === 14) return isValidCnpj(digits);
    return false;
}

/**
 * Máscara de telefone/WhatsApp: (00) 0000-0000 ou (00) 00000-0000.
 */
export function maskPhone(value) {
    const digits = onlyDigits(value).slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Valida telefone/WhatsApp (10 ou 11 dígitos, DDD válido, sem sequência repetida).
 */
export function isValidPhone(value) {
    const digits = onlyDigits(value);
    if (digits.length !== 10 && digits.length !== 11) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    const ddd = Number(digits.slice(0, 2));
    if (ddd < 11 || ddd > 99) return false;
    return true;
}

/**
 * Máscara de CEP: 00000-000.
 */
export function maskCep(value) {
    const digits = onlyDigits(value).slice(0, 8);
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)}-${digits.slice(5, 8)}`;
}

/**
 * Valida CEP (8 dígitos, bloqueando sequências repetidas inválidas).
 */
export function isValidCep(value) {
    const digits = onlyDigits(value);
    if (digits.length !== 8) return false;
    if (/^(\d)\1{7}$/.test(digits)) return false;
    return true;
}

/**
 * Formata UF em tempo real: apenas 2 letras MAIÚSCULAS.
 */
export function formatUfInput(value) {
    return String(value ?? '')
        .replace(/[^a-zA-Z]/g, '')
        .slice(0, 2)
        .toUpperCase();
}

/**
 * Valida UF brasileira oficial (2 letras maiúsculas).
 */
export function isValidUf(value) {
    const normalized = formatUfInput(value);
    return normalized.length === 2 && BR_UFS.includes(normalized);
}

/**
 * Separa string legada combinada como "Munhoz-Mg" ou "Campinas / SP" em { cidade, uf }.
 */
export function splitLegacyCityUf(value) {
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

/**
 * Valida Cidade e UF separados.
 */
export function validateCityAndUf(cidade, uf) {
    const errors = {};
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
export const ACTIVE_CREA_STATUSES = ['SELF_DECLARED', 'VERIFIED'];

export function isActiveAgronomistStatus(creaStatus) {
    return ACTIVE_CREA_STATUSES.includes(String(creaStatus || '').toUpperCase().trim());
}

/**
 * Formata número/código do CREA ou RNP 10 dígitos (sem UF) em MAIÚSCULAS.
 */
export function formatCreaNumber(value) {
    let raw = String(value ?? '')
        .trim()
        .toUpperCase()
        .replace(/^(CREA|RNP)[\s:/-]*/i, '');

    const prefixUf = raw.match(/^([A-Z]{2})[\s/-]+([0-9].*)$/);
    if (prefixUf && BR_UFS.includes(prefixUf[1])) {
        raw = prefixUf[2];
    }

    return raw
        .replace(/\//g, '-')
        .replace(/[^A-Z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);
}

/**
 * Valida número/código do CREA Regional (4..12 dígitos + sufixo opcional -D/-P) ou RNP Nacional (10 dígitos).
 */
export function isValidCreaNumber(value) {
    const clean = formatCreaNumber(value);
    if (clean.length < 4 || clean.length > 20) return false;
    const digits = onlyDigits(clean);
    if (digits.length < 4 || digits.length > 12) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    return /^\d{4,12}(-[DPVSA])?$/.test(clean);
}

export function getCreaTransparencyBadge(creaStatus, creaNumero, creaUf) {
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

/**
 * Separa CREA legado ("CREA 12345-D / SP" ou "123456/MG") em { creaNumero, creaUf }.
 */
export function splitLegacyCrea(value) {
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

/**
 * Valida CREA separado em número e UF.
 */
export function validateCrea(creaNumero, creaUf) {
    const errors = {};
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

/**
 * Valida endereço condicional (RURAL vs URBANO) sem exigir campos urbanos no campo.
 */
export function validateAddress(address = {}) {
    const errors = {};
    const tipoEndereco =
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
        // CEP é opcional na zona rural, mas se informado precisa ser válido
        if (cepDigits.length > 0 && !isValidCep(cleanCep)) {
            errors.cep = 'CEP inválido. Use o formato 00000-000 ou deixe em branco.';
        }
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

/**
 * Normaliza e monta resumo de endereço estruturado (RURAL ou URBANO) em MAIÚSCULAS.
 */
export function buildNormalizedAddress(address = {}) {
    const tipoEndereco =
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

    const parts = [];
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

/**
 * Traduz erros de banco, RLS, autenticação e rede para mensagens amigáveis ao usuário final.
 * Nunca expõe mensagens cruas de SQL/RLS ("new row violates row-level security policy...").
 */
export function translateFriendlyError(error) {
    const raw =
        typeof error === 'string'
            ? error
            : error?.message || error?.error_description || error?.details || '';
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
        return 'Sem conexão no momento. Seus dados foram salvos no aparelho e serão enviados assim que a internet voltar.';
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
