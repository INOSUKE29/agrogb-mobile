import {
    ADDRESS_TYPES,
    buildNormalizedAddress,
    formatCreaNumber,
    formatUfInput,
    formatUpperInput,
    isValidCep,
    isValidCnpj,
    isValidCpf,
    isValidCpfCnpj,
    isValidPhone,
    isValidUf,
    maskCep,
    maskCnpj,
    maskCpf,
    maskCpfCnpj,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
    splitLegacyCityUf,
    splitLegacyCrea,
    translateFriendlyError,
    validateAddress,
    validateCityAndUf,
    validateCrea,
} from '../src/utils/formStandard';
import { translateAuthError } from '../src/utils/errorHelpers';

describe('AgroGB FormStandard — Regras Unificadas de Formulários', () => {
    describe('Caixa Alta Automática e Normalização', () => {
        it('converte textos para MAIÚSCULAS, remove bordas e espaços duplicados', () => {
            expect(normalizeUpperText('  joão   da   silva  ')).toBe('JOÃO DA SILVA');
            expect(normalizeUpperText('sítio   boa   vista')).toBe('SÍTIO BOA VISTA');
            expect(normalizeUpperText('')).toBe('');
        });

        it('formata digitação em tempo real em MAIÚSCULAS sem espaços duplicados', () => {
            expect(formatUpperInput('  bruno   pedro ')).toBe('BRUNO PEDRO ');
            expect(formatUpperInput('munhoz')).toBe('MUNHOZ');
        });

        it('normaliza e-mail em minúsculas e sem espaços', () => {
            expect(normalizeEmail('  Produtor@AgroGB.com  ')).toBe('produtor@agrogb.com');
        });
    });

    describe('Máscaras e Validação de CPF e CNPJ', () => {
        it('aplica máscara de CPF e CNPJ em tempo real', () => {
            expect(maskCpf('52998224725')).toBe('529.982.247-25');
            expect(maskCnpj('11222333000181')).toBe('11.222.333/0001-81');
            expect(maskCpfCnpj('52998224725')).toBe('529.982.247-25');
            expect(maskCpfCnpj('11222333000181')).toBe('11.222.333/0001-81');
        });

        it('valida CPF verdadeiro e rejeita dígitos inválidos e sequências repetidas', () => {
            expect(isValidCpf('529.982.247-25')).toBe(true);
            expect(isValidCpf('52998224725')).toBe(true);
            expect(isValidCpf('529.982.247-26')).toBe(false);
            expect(isValidCpf('111.111.111-11')).toBe(false);
            expect(isValidCpf('000.000.000-00')).toBe(false);
            expect(isValidCpf('12345')).toBe(false);
        });

        it('valida CNPJ verdadeiro e rejeita dígitos inválidos e sequências repetidas', () => {
            expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
            expect(isValidCnpj('11222333000181')).toBe(true);
            expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
            expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
            expect(isValidCnpj('11.111.111/1111-11')).toBe(false);
        });

        it('valida automaticamente CPF ou CNPJ conforme quantidade de dígitos', () => {
            expect(isValidCpfCnpj('529.982.247-25')).toBe(true);
            expect(isValidCpfCnpj('11.222.333/0001-81')).toBe(true);
            expect(isValidCpfCnpj('999.999.999-99')).toBe(false);
            expect(isValidCpfCnpj('123456789012')).toBe(false);
        });
    });

    describe('Separação de Cidade e UF', () => {
        it('formata UF em exatamente 2 letras MAIÚSCULAS e valida siglas brasileiras', () => {
            expect(formatUfInput('mg12')).toBe('MG');
            expect(formatUfInput('sp')).toBe('SP');
            expect(isValidUf('MG')).toBe(true);
            expect(isValidUf('sp')).toBe(true);
            expect(isValidUf('XX')).toBe(false);
            expect(isValidUf('M')).toBe(false);
        });

        it('separa string legada combinada como Munhoz-Mg em cidade e UF separados', () => {
            expect(splitLegacyCityUf('Munhoz-Mg')).toEqual({ cidade: 'MUNHOZ', uf: 'MG' });
            expect(splitLegacyCityUf('Campinas / sp')).toEqual({ cidade: 'CAMPINAS', uf: 'SP' });
        });

        it('valida cidade e UF separados corretamente', () => {
            const ok = validateCityAndUf('  munhoz ', 'mg');
            expect(ok.isValid).toBe(true);
            expect(ok.cidade).toBe('MUNHOZ');
            expect(ok.uf).toBe('MG');

            const fail = validateCityAndUf('', 'ZZ');
            expect(fail.isValid).toBe(false);
            expect(fail.errors.cidade).toBeTruthy();
            expect(fail.errors.uf).toBeTruthy();
        });
    });

    describe('CREA Separado (Número e UF)', () => {
        it('formata e valida número e UF do CREA em campos separados', () => {
            expect(formatCreaNumber('crea 12345-d')).toBe('12345-D');
            const valid = validateCrea('123456-d', 'mg');
            expect(valid.isValid).toBe(true);
            expect(valid.creaNumero).toBe('123456-D');
            expect(valid.creaUf).toBe('MG');
            expect(valid.creaFormatado).toBe('123456-D/MG');

            const invalid = validateCrea('12', 'XX');
            expect(invalid.isValid).toBe(false);
            expect(invalid.errors.creaNumero).toBeTruthy();
            expect(invalid.errors.creaUf).toBeTruthy();
        });

        it('separa CREA legado combinado em número e UF', () => {
            expect(splitLegacyCrea('CREA 12345-D / SP')).toEqual({
                creaNumero: '12345-D',
                creaUf: 'SP',
            });
        });
    });

    describe('Telefone / WhatsApp e CEP', () => {
        it('aplica máscaras automáticas de telefone (10 e 11 dígitos) e CEP', () => {
            expect(maskPhone('3534661234')).toBe('(35) 3466-1234');
            expect(maskPhone('35999887766')).toBe('(35) 99988-7766');
            expect(maskCep('37620000')).toBe('37620-000');
        });

        it('valida quantidade de dígitos de telefone e CEP', () => {
            expect(isValidPhone('(35) 99988-7766')).toBe(true);
            expect(isValidPhone('(35) 3466-1234')).toBe(true);
            expect(isValidPhone('(35) 9998-776')).toBe(false);
            expect(isValidPhone('(00) 00000-0000')).toBe(false);

            expect(isValidCep('37620-000')).toBe(true);
            expect(isValidCep('3762-000')).toBe(false);
            expect(isValidCep('00000-000')).toBe(false);
        });
    });

    describe('Endereço Rural vs. Urbano', () => {
        it('aceita endereço rural sem exigir rua, número urbano ou CEP', () => {
            const res = validateAddress({
                tipoEndereco: ADDRESS_TYPES.RURAL,
                propriedadeNome: 'Sítio Morro Alto',
                cidade: 'Munhoz',
                uf: 'mg',
                cep: '',
            });
            expect(res.isValid).toBe(true);

            const built = buildNormalizedAddress({
                tipoEndereco: ADDRESS_TYPES.RURAL,
                propriedadeNome: '  sítio morro alto ',
                referenciaRural: 'estrada km 5',
                cidade: 'munhoz',
                uf: 'mg',
            });
            expect(built.tipo_endereco).toBe('RURAL');
            expect(built.cidade).toBe('MUNHOZ');
            expect(built.uf).toBe('MG');
            expect(built.endereco).toContain('SÍTIO MORRO ALTO');
            expect(built.endereco).toContain('MUNHOZ/MG');
        });

        it('exige logradouro, bairro e CEP válido em endereço urbano', () => {
            const invalidUrban = validateAddress({
                tipoEndereco: ADDRESS_TYPES.URBANO,
                cidade: 'Munhoz',
                uf: 'MG',
                logradouro: '',
                bairroComunidade: '',
                cep: '',
            });
            expect(invalidUrban.isValid).toBe(false);
            expect(invalidUrban.errors.logradouro).toBeTruthy();
            expect(invalidUrban.errors.bairroComunidade).toBeTruthy();
            expect(invalidUrban.errors.cep).toBeTruthy();

            const validUrban = validateAddress({
                tipoEndereco: ADDRESS_TYPES.URBANO,
                cidade: 'Munhoz',
                uf: 'MG',
                logradouro: 'Avenida Brasil',
                numeroEndereco: '120',
                bairroComunidade: 'Centro',
                cep: '37620-000',
            });
            expect(validUrban.isValid).toBe(true);
        });
    });

    describe('Tratamento Amigável de Erros de RLS e Banco', () => {
        it('nunca expõe erro cru de RLS ou SQL ao usuário final', () => {
            const rawRls = 'new row violates row-level security policy for table "profiles"';
            const friendly = translateFriendlyError(rawRls);

            expect(friendly.toLowerCase()).not.toContain('row-level security');
            expect(friendly.toLowerCase()).not.toContain('new row violates');
            expect(friendly.toLowerCase()).not.toContain('dev msg');
            expect(friendly).toContain('permissão');

            expect(translateAuthError(rawRls)).toBe(friendly);
        });
    });
});
