import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    BadgeCheck,
    CheckCircle2,
    AlertCircle,
    Eye,
    EyeOff,
    FlaskConical,
    RefreshCw,
    Sprout,
    Sun,
    Moon,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { useTheme } from '../../contexts/ThemeProvider';
import {
    formatUpperInput,
    isValidCpfCnpj,
    isValidEmail,
    isValidPhone,
    maskCpfCnpj,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
    splitLegacyCityUf,
    splitLegacyCrea,
    translateFriendlyError,
    validateCityAndUf,
    validateCrea,
} from '../../utils/formStandard';
import logoOficial from '../../assets/logo_oficial.png';

type SignupRole = 'AGRICULTOR' | 'AGRONOMO';

export default function RegisterScreen() {
    const navigate = useNavigate();
    const { resolvedTheme, setTheme } = useTheme();

    const [signupRole, setSignupRole] = useState<SignupRole>('AGRICULTOR');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [docOrCrea, setDocOrCrea] = useState('');
    const [phone, setPhone] = useState('');
    const [organization, setOrganization] = useState('');
    const [cityUf, setCityUf] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [acceptedTerms, setAcceptedTerms] = useState(false);

    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const isAgronomist = signupRole === 'AGRONOMO';

    const setFieldError = (key: string, msg: string) => {
        setFieldErrors((prev) => {
            if (!msg) {
                if (!(key in prev)) return prev;
                const next = { ...prev };
                delete next[key];
                return next;
            }
            return { ...prev, [key]: msg };
        });
    };

    const handleRoleChange = (nextRole: SignupRole) => {
        setSignupRole(nextRole);
        setDocOrCrea('');
        setFieldError('docOrCrea', '');
    };

    const validateFieldOnBlur = (field: string) => {
        if (field === 'fullName') {
            const clean = normalizeUpperText(fullName);
            setFullName(clean);
            setFieldError('fullName', clean && clean.length < 3 ? 'Informe seu nome completo (mín. 3 letras).' : '');
        } else if (field === 'email') {
            const clean = normalizeEmail(email);
            setFieldError('email', clean && !isValidEmail(clean) ? 'Informe um e-mail válido.' : '');
        } else if (field === 'docOrCrea') {
            const trimmed = docOrCrea.trim();
            if (!trimmed) {
                setFieldError('docOrCrea', '');
                return;
            }
            if (isAgronomist) {
                const { creaNumero, creaUf } = splitLegacyCrea(trimmed);
                const result = validateCrea(creaNumero, creaUf);
                const firstErr = Object.values(result.errors)[0];
                setFieldError('docOrCrea', result.isValid ? '' : firstErr || 'Informe CREA e UF (ex.: 145892-D/MG).');
            } else {
                setFieldError('docOrCrea', isValidCpfCnpj(trimmed) ? '' : 'CPF ou CNPJ inválido.');
            }
        } else if (field === 'phone') {
            const trimmed = phone.trim();
            setFieldError('phone', trimmed && !isValidPhone(trimmed) ? 'Informe um telefone válido com DDD.' : '');
        } else if (field === 'cityUf') {
            const trimmed = cityUf.trim();
            if (!trimmed) {
                setFieldError('cityUf', '');
                return;
            }
            const { cidade, uf } = splitLegacyCityUf(trimmed);
            const result = validateCityAndUf(cidade, uf);
            const firstErr = Object.values(result.errors)[0];
            setFieldError('cityUf', result.isValid ? '' : firstErr || 'Informe Município / UF (ex.: Sorriso / MT).');
        } else if (field === 'organization') {
            setOrganization((prev) => normalizeUpperText(prev));
        } else if (field === 'password') {
            setFieldError('password', password && password.length < 8 ? 'A senha deve ter no mínimo 8 caracteres.' : '');
        } else if (field === 'confirmPassword') {
            setFieldError(
                'confirmPassword',
                confirmPassword && confirmPassword !== password ? 'A confirmação de senha não confere.' : ''
            );
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.production.');
            return;
        }

        setErrorMsg('');

        const cleanName = normalizeUpperText(fullName);
        const cleanEmail = normalizeEmail(email);
        const cleanPhone = phone.trim() ? maskPhone(phone) : '';
        const cleanOrg = normalizeUpperText(organization);

        const nextErrors: Record<string, string> = {};
        if (cleanName.length < 3) nextErrors.fullName = 'Informe seu nome completo (mínimo 3 letras).';
        if (!isValidEmail(cleanEmail)) nextErrors.email = 'Informe um e-mail válido.';
        if (cleanPhone && !isValidPhone(cleanPhone)) nextErrors.phone = 'Informe um telefone válido com DDD.';

        let cpfCnpjValue: string | null = null;
        let creaNumeroValue: string | null = null;
        let creaUfValue: string | null = null;

        if (docOrCrea.trim()) {
            if (isAgronomist) {
                const parsed = splitLegacyCrea(docOrCrea);
                const result = validateCrea(parsed.creaNumero, parsed.creaUf);
                if (!result.isValid) {
                    nextErrors.docOrCrea = Object.values(result.errors)[0] || 'Informe CREA e UF (ex.: 145892-D/MG).';
                } else {
                    creaNumeroValue = result.creaNumero;
                    creaUfValue = result.creaUf;
                }
            } else {
                if (!isValidCpfCnpj(docOrCrea)) {
                    nextErrors.docOrCrea = 'CPF ou CNPJ inválido.';
                } else {
                    cpfCnpjValue = maskCpfCnpj(docOrCrea);
                }
            }
        }

        let cidadeValue: string | null = null;
        let ufValue: string | null = null;
        if (cityUf.trim()) {
            const parsedCity = splitLegacyCityUf(cityUf);
            const result = validateCityAndUf(parsedCity.cidade, parsedCity.uf);
            if (!result.isValid) {
                nextErrors.cityUf = Object.values(result.errors)[0] || 'Informe Município / UF (ex.: Sorriso / MT).';
            } else {
                cidadeValue = normalizeUpperText(result.cidade);
                ufValue = result.uf.toUpperCase();
            }
        }

        if (password.length < 8) nextErrors.password = 'A senha deve ter no mínimo 8 caracteres.';
        if (password !== confirmPassword) nextErrors.confirmPassword = 'A confirmação de senha não confere.';
        if (!acceptedTerms) {
            setErrorMsg('Aceite os Termos de Uso e a Política de Privacidade para continuar.');
        }

        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0 || !acceptedTerms) {
            if (!errorMsg && Object.keys(nextErrors).length > 0) {
                setErrorMsg('Revise os campos destacados antes de concluir seu cadastro.');
            }
            return;
        }

        setLoading(true);
        try {
            const creaStatusValue = isAgronomist && creaNumeroValue && creaUfValue ? 'SELF_DECLARED' : 'PENDING';

            const { data: authData, error: authErr } = await supabase.auth.signUp({
                email: cleanEmail,
                password,
                options: {
                    data: {
                        nome_completo: cleanName,
                        full_name: cleanName,
                        role: signupRole,
                        nivel: signupRole,
                        telefone: cleanPhone || null,
                        cpf_cnpj: cpfCnpjValue,
                        crea_numero: creaNumeroValue,
                        crea_uf: creaUfValue,
                        propriedade_nome: cleanOrg || null,
                        cidade: cidadeValue,
                        uf: ufValue,
                    },
                },
            });

            if (authErr) throw authErr;

            const userId = authData?.user?.id;
            if (!userId) {
                throw new Error('Não foi possível concluir o cadastro.');
            }

            if (authData.session) {
                const { error: profileErr } = await supabase.from('profiles').upsert(
                    {
                        id: userId,
                        email: cleanEmail,
                        username: cleanEmail.split('@')[0],
                        nome_completo: cleanName,
                        full_name: cleanName,
                        role: signupRole,
                        is_producer: !isAgronomist,
                        is_agronomist: isAgronomist,
                        telefone: cleanPhone || null,
                        cpf_cnpj: cpfCnpjValue,
                        crea_numero: creaNumeroValue,
                        crea_uf: creaUfValue,
                        crea_status: creaStatusValue,
                        propriedade_nome: cleanOrg || null,
                        cidade: cidadeValue,
                        uf: ufValue,
                        updated_at: new Date().toISOString(),
                    },
                    { onConflict: 'id' }
                );

                if (profileErr) {
                    console.warn('Aviso ao atualizar perfil no cadastro:', profileErr);
                }

                if (!isAgronomist) {
                    const { error: clienteErr } = await supabase.from('clientes').upsert(
                        {
                            id: userId,
                            nome: cleanName,
                            email: cleanEmail,
                        },
                        { onConflict: 'id' }
                    );
                    if (clienteErr) {
                        console.warn('Aviso ao registrar cliente no cadastro:', clienteErr);
                    }
                }

                navigate('/dashboard');
                return;
            }

            navigate('/', {
                state: {
                    email: cleanEmail,
                    successMsg:
                        'Conta criada com sucesso! Verifique sua caixa de entrada para confirmar o e-mail e depois faça login.',
                },
            });
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const inputClass =
        'w-full min-h-[42px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] transition-colors';

    return (
        <div className="min-h-screen w-full overflow-y-auto grid grid-cols-1 lg:grid-cols-12 bg-[var(--surface)] text-[var(--on-surface)] transition-colors duration-200">
            {/* Painel Lateral de Boas-vindas */}
            <aside className="lg:col-span-5 relative bg-[var(--surface-sidebar)] border-b lg:border-b-0 lg:border-r border-[var(--outline)] flex flex-col justify-between p-8 lg:p-10 overflow-hidden">
                <img
                    src="./hero_agrogb.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
                />
                <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        background:
                            'linear-gradient(180deg, color-mix(in srgb, var(--surface-sidebar) 95%, transparent) 0%, color-mix(in srgb, var(--surface) 88%, transparent) 55%, color-mix(in srgb, var(--surface-sidebar) 96%, transparent) 100%)',
                    }}
                />

                <header className="relative z-10 flex items-center justify-between gap-4">
                    <Link to="/" className="inline-flex items-center gap-2">
                        <img src={logoOficial} alt="AgroGB" className="h-10 w-auto object-contain" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light')}
                        aria-label="Alternar tema claro ou escuro"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-container)] border border-[var(--outline)] text-[var(--on-surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                        {resolvedTheme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    </button>
                </header>

                <div className="relative z-10 my-8 lg:my-10 flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="text-3xl font-black text-[var(--on-surface)] leading-tight tracking-tight">
                            Comece sua operação digital no AgroGB
                        </h1>
                        <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed">
                            Configure seu acesso em poucos minutos e integre os dados da propriedade com seu consultor agronômico.
                        </p>
                    </div>

                    <ol className="flex flex-col gap-3.5">
                        <li className="flex items-start gap-3 bg-[var(--surface-container)]/85 border border-[var(--outline)] rounded-2xl p-4">
                            <BadgeCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                            <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-bold text-[var(--on-surface)]">Escolha seu perfil</span>
                                <span className="text-xs text-[var(--on-surface-variant)]">
                                    Produtor Rural ou Agrônomo Consultor com painel dedicado.
                                </span>
                            </div>
                        </li>
                        <li className="flex items-start gap-3 bg-[var(--surface-container)]/85 border border-[var(--outline)] rounded-2xl p-4">
                            <Sprout className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                            <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-bold text-[var(--on-surface)]">Vincule a propriedade</span>
                                <span className="text-xs text-[var(--on-surface-variant)]">
                                    Cadastre sua fazenda ou registro profissional para liberar os talhões.
                                </span>
                            </div>
                        </li>
                        <li className="flex items-start gap-3 bg-[var(--surface-container)]/85 border border-[var(--outline)] rounded-2xl p-4">
                            <RefreshCw className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                            <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-bold text-[var(--on-surface)]">Mesmo acesso no celular</span>
                                <span className="text-xs text-[var(--on-surface-variant)]">
                                    Use a mesma conta no aplicativo móvel offline e no painel desktop.
                                </span>
                            </div>
                        </li>
                    </ol>
                </div>

                <footer className="relative z-10 border-t border-[var(--outline)] pt-5 text-xs font-semibold text-[var(--on-surface-variant)]">
                    Suporte técnico para produtores e consultores
                </footer>
            </aside>

            {/* Formulário de Cadastro */}
            <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-8 lg:p-12 bg-[var(--surface)]">
                <div className="w-full max-w-2xl bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-6 sm:p-8 flex flex-col gap-6 shadow-sm animate-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-2xl font-extrabold text-[var(--on-surface)] tracking-tight">
                                Criar conta
                            </h2>
                            <p className="text-sm text-[var(--on-surface-variant)]">
                                Preencha seus dados para liberar o acesso à plataforma.
                            </p>
                        </div>
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:underline"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Já tenho conta
                        </Link>
                    </div>

                    {errorMsg && (
                        <div
                            role="alert"
                            className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 flex items-start gap-2.5 text-sm font-medium text-red-600 dark:text-red-400"
                        >
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Seleção de Perfil */}
                    <div className="flex flex-col gap-2">
                        <span className="text-xs font-bold text-[var(--on-surface)]">Tipo de perfil</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => handleRoleChange('AGRICULTOR')}
                                className={`text-left p-4 rounded-xl border flex items-start gap-3 transition-all cursor-pointer ${
                                    !isAgronomist
                                        ? 'border-2 border-[var(--accent)] bg-[var(--primary)]/10'
                                        : 'border-[var(--outline)] bg-[var(--surface)] hover:border-[var(--accent)]/60'
                                }`}
                            >
                                <Sprout className={`w-5 h-5 mt-0.5 shrink-0 ${!isAgronomist ? 'text-[var(--accent)]' : 'text-[var(--on-surface-variant)]'}`} />
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-sm font-bold text-[var(--on-surface)]">Produtor Rural</span>
                                    <span className="text-xs text-[var(--on-surface-variant)]">
                                        Gestão de fazenda, safra, estoque e caixa.
                                    </span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleRoleChange('AGRONOMO')}
                                className={`text-left p-4 rounded-xl border flex items-start gap-3 transition-all cursor-pointer ${
                                    isAgronomist
                                        ? 'border-2 border-[var(--accent)] bg-[var(--primary)]/10'
                                        : 'border-[var(--outline)] bg-[var(--surface)] hover:border-[var(--accent)]/60'
                                }`}
                            >
                                <FlaskConical className={`w-5 h-5 mt-0.5 shrink-0 ${isAgronomist ? 'text-[var(--accent)]' : 'text-[var(--on-surface-variant)]'}`} />
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-sm font-bold text-[var(--on-surface)]">Agrônomo Consultor</span>
                                    <span className="text-xs text-[var(--on-surface-variant)]">
                                        Clientes, vistorias e receituários técnicos.
                                    </span>
                                </div>
                            </button>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-name" className="text-xs font-bold text-[var(--on-surface)]">
                                Nome completo *
                            </label>
                            <input
                                id="reg-name"
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(formatUpperInput(e.target.value))}
                                onBlur={() => validateFieldOnBlur('fullName')}
                                placeholder="EX.: JOÃO DA SILVA"
                                className={inputClass}
                                required
                            />
                            {fieldErrors.fullName && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.fullName}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-email" className="text-xs font-bold text-[var(--on-surface)]">
                                E-mail profissional *
                            </label>
                            <input
                                id="reg-email"
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                onBlur={() => validateFieldOnBlur('email')}
                                placeholder="nome@propriedade.com.br"
                                className={inputClass}
                                required
                            />
                            {fieldErrors.email && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.email}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-doc" className="text-xs font-bold text-[var(--on-surface)]">
                                {isAgronomist ? 'Registro CREA / UF (opcional)' : 'CPF ou CNPJ (opcional)'}
                            </label>
                            <input
                                id="reg-doc"
                                type="text"
                                value={docOrCrea}
                                onChange={(e) =>
                                    setDocOrCrea(
                                        isAgronomist ? e.target.value.toUpperCase() : maskCpfCnpj(e.target.value)
                                    )
                                }
                                onBlur={() => validateFieldOnBlur('docOrCrea')}
                                placeholder={isAgronomist ? 'EX.: 145892-D/MG' : '000.000.000-00'}
                                className={`${inputClass} tabular-nums`}
                            />
                            {fieldErrors.docOrCrea && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.docOrCrea}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-phone" className="text-xs font-bold text-[var(--on-surface)]">
                                Telefone / WhatsApp (opcional)
                            </label>
                            <input
                                id="reg-phone"
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(maskPhone(e.target.value))}
                                onBlur={() => validateFieldOnBlur('phone')}
                                placeholder="(00) 00000-0000"
                                className={`${inputClass} tabular-nums`}
                            />
                            {fieldErrors.phone && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.phone}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-org" className="text-xs font-bold text-[var(--on-surface)]">
                                {isAgronomist ? 'Consultoria / Empresa (opcional)' : 'Nome da fazenda (opcional)'}
                            </label>
                            <input
                                id="reg-org"
                                type="text"
                                value={organization}
                                onChange={(e) => setOrganization(formatUpperInput(e.target.value))}
                                onBlur={() => validateFieldOnBlur('organization')}
                                placeholder={isAgronomist ? 'EX.: AGRO CONSULTORIA' : 'EX.: FAZENDA BOA VISTA'}
                                className={inputClass}
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-city" className="text-xs font-bold text-[var(--on-surface)]">
                                Município / UF (opcional)
                            </label>
                            <input
                                id="reg-city"
                                type="text"
                                value={cityUf}
                                onChange={(e) => setCityUf(formatUpperInput(e.target.value))}
                                onBlur={() => validateFieldOnBlur('cityUf')}
                                placeholder="EX.: SORRISO / MT"
                                className={inputClass}
                            />
                            {fieldErrors.cityUf && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.cityUf}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-pass" className="text-xs font-bold text-[var(--on-surface)]">
                                Senha *
                            </label>
                            <div className="relative">
                                <input
                                    id="reg-pass"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    onBlur={() => validateFieldOnBlur('password')}
                                    placeholder="Mínimo 8 caracteres"
                                    className={`${inputClass} pr-10`}
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                            {fieldErrors.password && (
                                <span className="text-xs text-red-600 dark:text-red-400">{fieldErrors.password}</span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="reg-pass-confirm" className="text-xs font-bold text-[var(--on-surface)]">
                                Confirmar senha *
                            </label>
                            <input
                                id="reg-pass-confirm"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                onBlur={() => validateFieldOnBlur('confirmPassword')}
                                placeholder="Repita a senha"
                                className={inputClass}
                                required
                            />
                            {fieldErrors.confirmPassword && (
                                <span className="text-xs text-red-600 dark:text-red-400">
                                    {fieldErrors.confirmPassword}
                                </span>
                            )}
                        </div>

                        <div className="sm:col-span-2 pt-1">
                            <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={acceptedTerms}
                                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-[var(--outline)] accent-[var(--primary)] cursor-pointer"
                                />
                                <span className="text-xs sm:text-sm text-[var(--on-surface-variant)] leading-relaxed">
                                    Concordo com os Termos de Uso e a Política de Privacidade do AgroGB (LGPD).
                                </span>
                            </label>
                        </div>

                        <div className="sm:col-span-2 pt-2">
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full min-h-[46px] bg-[var(--primary)] hover:opacity-95 text-white font-bold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                            >
                                {loading ? (
                                    <span className="animate-pulse">Criando sua conta...</span>
                                ) : (
                                    <>
                                        <span>Criar minha conta</span>
                                        <CheckCircle2 className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </main>
        </div>
    );
}
