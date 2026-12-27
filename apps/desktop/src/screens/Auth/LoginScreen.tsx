import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    Lock,
    Mail,
    ArrowRight,
    ShieldCheck,
    Eye,
    EyeOff,
    CheckCircle2,
    AlertCircle,
    Sprout,
    FlaskConical,
    TrendingUp,
    Sun,
    Moon,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { useTheme } from '../../contexts/ThemeProvider';
import {
    isValidEmail,
    normalizeEmail,
    translateFriendlyError,
} from '../../utils/formStandard';
import logoOficial from '../../assets/logo_oficial.png';
import heroBg from '../../assets/hero.png';

const ALLOWED_ROLES = new Set(['ADMIN', 'AGRONOMO', 'CLIENTE', 'AGRICULTOR', 'PRODUTOR']);
const ACTIVE_CREA_STATUSES = new Set(['SELF_DECLARED', 'VERIFIED']);
const REMEMBER_EMAIL_KEY = 'agrogb_remembered_email';

type AuthLocationState = {
    email?: string;
    successMsg?: string;
};

export default function LoginScreen() {
    const navigate = useNavigate();
    const location = useLocation();
    const { resolvedTheme, setTheme } = useTheme();
    const routeState = (location.state as AuthLocationState | null) || null;

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);

    const [emailError, setEmailError] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        if (routeState?.email) {
            setEmail(routeState.email);
        } else {
            try {
                const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
                if (savedEmail) {
                    setEmail(savedEmail);
                    setRememberMe(true);
                }
            } catch {
                // Ignora erro de acesso ao localStorage
            }
        }
        if (routeState?.successMsg) {
            setSuccessMsg(routeState.successMsg);
        }
    }, [routeState?.email, routeState?.successMsg]);

    const handleEmailBlur = () => {
        const cleanEmail = normalizeEmail(email);
        if (cleanEmail && !isValidEmail(cleanEmail)) {
            setEmailError('Informe um endereço de e-mail válido.');
        } else {
            setEmailError('');
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupabaseConfigured) {
            setErrorMsg(
                'Servidor não configurado neste build. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.production e gere o instalador novamente.'
            );
            return;
        }

        const cleanEmail = normalizeEmail(email);
        if (!isValidEmail(cleanEmail)) {
            setEmailError('Informe um endereço de e-mail válido.');
            setErrorMsg('Informe um endereço de e-mail válido.');
            return;
        }
        setEmailError('');

        if (!password) {
            setErrorMsg('Informe sua senha de acesso.');
            return;
        }

        setLoading(true);
        setErrorMsg('');
        setSuccessMsg('');

        try {
            try {
                if (rememberMe) {
                    localStorage.setItem(REMEMBER_EMAIL_KEY, cleanEmail);
                } else {
                    localStorage.removeItem(REMEMBER_EMAIL_KEY);
                }
            } catch {
                // Ignora erro de localStorage
            }

            const { data, error } = await supabase.auth.signInWithPassword({
                email: cleanEmail,
                password,
            });

            if (error) throw error;

            if (data.user) {
                const { data: profile, error: profileError } = await supabase
                    .from('profiles')
                    .select('role, is_producer, is_agronomist, crea_status')
                    .eq('id', data.user.id)
                    .single();

                if (profileError) {
                    setErrorMsg(translateFriendlyError(profileError));
                    await supabase.auth.signOut();
                    return;
                }

                if (!profile) {
                    setErrorMsg(
                        'Nenhum perfil encontrado para este usuário. Contate o suporte ou conclua seu cadastro.'
                    );
                    await supabase.auth.signOut();
                    return;
                }

                const normalizedRole = String(profile.role || '').toUpperCase();
                if (!ALLOWED_ROLES.has(normalizedRole)) {
                    setErrorMsg('Seu cadastro ainda está aguardando liberação de acesso.');
                    await supabase.auth.signOut();
                    return;
                }

                const isAdmin = normalizedRole === 'ADMIN';
                const creaStatus = String(profile.crea_status || '').toUpperCase();
                const isVerifiedDual = Boolean(
                    profile.is_producer &&
                        profile.is_agronomist &&
                        ACTIVE_CREA_STATUSES.has(creaStatus)
                );

                navigate(isAdmin || isVerifiedDual ? '/portais' : '/dashboard');
            }
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const toggleQuickTheme = () => {
        setTheme(resolvedTheme === 'light' ? 'dark' : 'light');
    };

    return (
        <div className="min-h-screen w-full overflow-y-auto grid grid-cols-1 lg:grid-cols-12 bg-[var(--surface)] text-[var(--on-surface)] transition-colors duration-200">
            {/* Painel Institucional / Hero */}
            <aside className="lg:col-span-7 relative bg-[var(--surface-sidebar)] border-b lg:border-b-0 lg:border-r border-[var(--outline)] flex flex-col justify-between p-8 lg:p-12 overflow-hidden">
                <img
                    src={heroBg}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                />
                <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        background:
                            'linear-gradient(135deg, color-mix(in srgb, var(--surface-sidebar) 94%, transparent) 0%, color-mix(in srgb, var(--surface) 88%, transparent) 55%, color-mix(in srgb, var(--surface-sidebar) 95%, transparent) 100%)',
                    }}
                />

                <header className="relative z-10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <img
                            src={logoOficial}
                            alt="AgroGB"
                            className="h-12 w-auto object-contain"
                        />
                    </div>
                    <div className="flex items-center gap-2.5">
                        <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--surface-container)] border border-[var(--outline)] text-xs font-bold text-[var(--accent)]">
                            <ShieldCheck className="w-4 h-4" />
                            Plataforma Web &amp; Campo
                        </span>
                        <button
                            type="button"
                            onClick={toggleQuickTheme}
                            aria-label="Alternar tema claro ou escuro"
                            title={resolvedTheme === 'light' ? 'Mudar para Escuro' : 'Mudar para Claro'}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-container)] border border-[var(--outline)] text-[var(--on-surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                        >
                            {resolvedTheme === 'light' ? (
                                <Moon className="w-4 h-4" />
                            ) : (
                                <Sun className="w-4 h-4" />
                            )}
                        </button>
                    </div>
                </header>

                <div className="relative z-10 my-10 lg:my-12 max-w-xl flex flex-col gap-6">
                    <h1 className="text-3xl lg:text-4xl font-black text-[var(--on-surface)] leading-tight tracking-tight">
                        Gestão rural integrada do talhão ao resultado financeiro
                    </h1>
                    <p className="text-sm lg:text-base text-[var(--on-surface-variant)] leading-relaxed">
                        Conecte produtores, agrônomos e equipe administrativa em um único painel
                        para acompanhar safras, estoque de insumos, receituários e fluxo de caixa.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                        <div className="bg-[var(--surface-container)]/90 border border-[var(--outline)] rounded-2xl p-4 flex flex-col gap-2">
                            <Sprout className="w-5 h-5 text-[var(--accent)]" />
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                Operação em Campo
                            </span>
                            <span className="text-xs text-[var(--on-surface-variant)] leading-relaxed">
                                Apontamentos de colheita, manejo e talhões.
                            </span>
                        </div>
                        <div className="bg-[var(--surface-container)]/90 border border-[var(--outline)] rounded-2xl p-4 flex flex-col gap-2">
                            <FlaskConical className="w-5 h-5 text-[var(--accent)]" />
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                Consultoria Técnica
                            </span>
                            <span className="text-xs text-[var(--on-surface-variant)] leading-relaxed">
                                Receituários, vistorias e bioestimulantes.
                            </span>
                        </div>
                        <div className="bg-[var(--surface-container)]/90 border border-[var(--outline)] rounded-2xl p-4 flex flex-col gap-2">
                            <TrendingUp className="w-5 h-5 text-[var(--accent)]" />
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                Controle Financeiro
                            </span>
                            <span className="text-xs text-[var(--on-surface-variant)] leading-relaxed">
                                Custos por centro, vendas e compras.
                            </span>
                        </div>
                    </div>
                </div>

                <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--outline)] pt-6 text-xs font-semibold text-[var(--on-surface-variant)]">
                    <span>AgroGB Tecnologia Agrícola • Safra 2025/2026</span>
                    <span>Sincronização ativa com aplicativo móvel</span>
                </footer>
            </aside>

            {/* Painel de Autenticação */}
            <main className="lg:col-span-5 flex items-center justify-center p-6 sm:p-8 lg:p-12 bg-[var(--surface)]">
                <div className="w-full max-w-md bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-7 sm:p-8 flex flex-col gap-6 shadow-sm animate-fade-in">
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-2xl font-extrabold text-[var(--on-surface)] tracking-tight">
                            Entrar na sua conta
                        </h2>
                        <p className="text-sm text-[var(--on-surface-variant)]">
                            Informe suas credenciais para acessar seu portal no AgroGB.
                        </p>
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

                    {successMsg && (
                        <div
                            role="status"
                            className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-start gap-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300"
                        >
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="login-email"
                                className="text-xs font-bold text-[var(--on-surface)]"
                            >
                                E-mail
                            </label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    id="login-email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    onBlur={handleEmailBlur}
                                    placeholder="seuemail@fazenda.com.br"
                                    className="w-full min-h-[44px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] transition-colors"
                                    required
                                />
                            </div>
                            {emailError && (
                                <span className="text-xs font-medium text-red-600 dark:text-red-400">
                                    {emailError}
                                </span>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label
                                    htmlFor="login-password"
                                    className="text-xs font-bold text-[var(--on-surface)]"
                                >
                                    Senha
                                </label>
                                <Link
                                    to="/recuperar-senha"
                                    state={email.trim() ? { email: normalizeEmail(email) } : undefined}
                                    className="text-xs font-bold text-[var(--accent)] hover:underline"
                                >
                                    Esqueci minha senha
                                </Link>
                            </div>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Digite sua senha"
                                    className="w-full min-h-[44px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl pl-10 pr-11 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] transition-colors"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] cursor-pointer"
                                >
                                    {showPassword ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
                            <input
                                type="checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                className="w-4 h-4 rounded border-[var(--outline)] accent-[var(--primary)] cursor-pointer"
                            />
                            <span className="text-sm text-[var(--on-surface-variant)]">
                                Manter meu e-mail salvo neste computador
                            </span>
                        </label>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full min-h-[46px] mt-1 bg-[var(--primary)] hover:opacity-95 text-white font-bold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                        >
                            {loading ? (
                                <span className="animate-pulse">Autenticando...</span>
                            ) : (
                                <>
                                    <span>Entrar no AgroGB</span>
                                    <ArrowRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="border-t border-[var(--outline)] pt-5 flex items-center justify-between gap-2 text-sm">
                        <span className="text-[var(--on-surface-variant)]">
                            Ainda não tem acesso?
                        </span>
                        <Link
                            to="/criar-conta"
                            className="font-bold text-[var(--accent)] hover:underline"
                        >
                            Criar nova conta
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}
