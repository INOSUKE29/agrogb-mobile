import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    AlertCircle,
    Eye,
    EyeOff,
    KeyRound,
    Mail,
    Send,
    Sun,
    Moon,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { useTheme } from '../../contexts/ThemeProvider';
import {
    isValidEmail,
    normalizeEmail,
    onlyDigits,
    translateFriendlyError,
} from '../../utils/formStandard';
import logoOficial from '../../assets/logo_oficial.png';

const NEUTRAL_SENT_MESSAGE =
    'Se o e-mail estiver cadastrado, enviamos um código de verificação e as instruções para redefinir sua senha.';

type ForgotLocationState = {
    email?: string;
};

export default function ForgotPasswordScreen() {
    const navigate = useNavigate();
    const location = useLocation();
    const { resolvedTheme, setTheme } = useTheme();
    const routeState = (location.state as ForgotLocationState | null) || null;

    const [step, setStep] = useState<1 | 2>(1);
    const [email, setEmail] = useState(routeState?.email || '');
    const [code, setCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    // Detecta quando o usuário chega autenticado via link de e-mail PASSWORD_RECOVERY
    const [recoverySessionReady, setRecoverySessionReady] = useState(false);

    const [cooldown, setCooldown] = useState(0);
    const [emailError, setEmailError] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'PASSWORD_RECOVERY') {
                setRecoverySessionReady(true);
                setStep(2);
                setErrorMsg('');
                setSuccessMsg('Link de recuperação validado! Crie sua nova senha abaixo.');
            }
        });

        // Verifica também se já existe hash de recuperação na URL ao abrir
        if (window.location.hash.includes('type=recovery')) {
            setRecoverySessionReady(true);
            setStep(2);
        }

        return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [cooldown]);

    const sendResetRequest = async () => {
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build.');
            return;
        }

        const cleanEmail = normalizeEmail(email);
        if (!isValidEmail(cleanEmail)) {
            setEmailError('Informe um e-mail válido.');
            setErrorMsg('Informe um e-mail válido para recuperação.');
            return;
        }
        setEmailError('');

        setLoading(true);
        setErrorMsg('');
        setSuccessMsg('');

        try {
            const redirectTo = window.location.protocol.startsWith('http')
                ? `${window.location.origin}/#/recuperar-senha`
                : undefined;

            const { error } = await supabase.auth.resetPasswordForEmail(
                cleanEmail,
                redirectTo ? { redirectTo } : undefined
            );

            // LGPD: mesmo que o erro indique usuário inexistente, mantemos resposta neutra
            if (error) {
                const lower = String(error.message || '').toLowerCase();
                if (!lower.includes('user not found') && !lower.includes('email not found')) {
                    if (lower.includes('rate limit') || error.status === 429) {
                        throw error;
                    }
                    console.warn('Aviso resetPasswordForEmail:', error.message);
                }
            }

            setEmail(cleanEmail);
            setCooldown(30);
            setSuccessMsg(NEUTRAL_SENT_MESSAGE);
            setStep(2);
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const handleStep1Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        await sendResetRequest();
    };

    const handleStep2Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build.');
            return;
        }

        setErrorMsg('');
        setSuccessMsg('');

        const cleanEmail = normalizeEmail(email);
        const cleanCode = onlyDigits(code);

        if (!recoverySessionReady) {
            if (!isValidEmail(cleanEmail)) {
                setErrorMsg('Volte à etapa 1 e informe um e-mail válido.');
                return;
            }
            if (cleanCode.length !== 6) {
                setErrorMsg('Digite o código de 6 dígitos enviado para o seu e-mail.');
                return;
            }
        }

        if (newPassword.length < 8) {
            setErrorMsg('A nova senha deve ter no mínimo 8 caracteres.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setErrorMsg('A confirmação da nova senha não confere.');
            return;
        }

        setLoading(true);
        try {
            if (!recoverySessionReady) {
                const { error: verifyErr } = await supabase.auth.verifyOtp({
                    email: cleanEmail,
                    token: cleanCode,
                    type: 'recovery',
                });
                if (verifyErr) throw verifyErr;
            }

            const { error: updateErr } = await supabase.auth.updateUser({
                password: newPassword,
            });
            if (updateErr) throw updateErr;

            // Encerra sessão temporária de recuperação para garantir login limpo
            await supabase.auth.signOut();

            navigate('/', {
                state: {
                    email: cleanEmail || undefined,
                    successMsg: 'Senha redefinida com sucesso! Entre com sua nova senha.',
                },
            });
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full overflow-y-auto bg-[var(--surface)] text-[var(--on-surface)] flex flex-col justify-between p-6 lg:p-10 transition-colors duration-200">
            {/* Cabeçalho */}
            <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
                <Link to="/" className="inline-flex items-center">
                    <img src={logoOficial} alt="AgroGB" className="h-10 w-auto object-contain" />
                </Link>
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light')}
                        aria-label="Alternar tema claro ou escuro"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-container)] border border-[var(--outline)] text-[var(--on-surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                        {resolvedTheme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    </button>
                    <Link
                        to="/"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] hover:border-[var(--accent)] text-xs font-bold text-[var(--on-surface)] transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Voltar para o login
                    </Link>
                </div>
            </header>

            {/* Cartão Central de Recuperação */}
            <main className="w-full max-w-md mx-auto my-8">
                <div className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-7 sm:p-8 flex flex-col gap-6 shadow-sm animate-fade-in">
                    <div className="flex items-center justify-between gap-4">
                        <div className="w-12 h-12 rounded-xl bg-[var(--primary)]/15 border border-[var(--outline)] flex items-center justify-center">
                            <KeyRound className="w-6 h-6 text-[var(--accent)]" />
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setStep(1)}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                                    step === 1
                                        ? 'bg-[var(--primary)] text-white'
                                        : 'bg-[var(--surface)] border border-[var(--outline)] text-[var(--on-surface-variant)]'
                                }`}
                            >
                                1. E-mail
                            </button>
                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                                    step === 2
                                        ? 'bg-[var(--primary)] text-white'
                                        : 'bg-[var(--surface)] border border-[var(--outline)] text-[var(--on-surface-variant)]'
                                }`}
                            >
                                2. Nova senha
                            </button>
                        </div>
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

                    {/* Etapa 1: Solicitar Código / Link */}
                    {step === 1 && (
                        <section className="flex flex-col gap-5">
                            <div className="flex flex-col gap-1.5">
                                <h1 className="text-2xl font-extrabold text-[var(--on-surface)] tracking-tight">
                                    Recuperar senha
                                </h1>
                                <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed">
                                    Informe o e-mail vinculado à sua conta AgroGB. Enviaremos um código de 6 dígitos ou link para redefinir sua senha.
                                </p>
                            </div>

                            <form onSubmit={handleStep1Submit} className="flex flex-col gap-4" noValidate>
                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="rec-email" className="text-xs font-bold text-[var(--on-surface)]">
                                        E-mail cadastrado
                                    </label>
                                    <div className="relative">
                                        <Mail className="w-4 h-4 text-[var(--on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            id="rec-email"
                                            type="email"
                                            autoComplete="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            onBlur={() => {
                                                const clean = normalizeEmail(email);
                                                setEmailError(clean && !isValidEmail(clean) ? 'Informe um e-mail válido.' : '');
                                            }}
                                            placeholder="seuemail@fazenda.com.br"
                                            className="w-full min-h-[44px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
                                            required
                                        />
                                    </div>
                                    {emailError && (
                                        <span className="text-xs text-red-600 dark:text-red-400">{emailError}</span>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full min-h-[46px] bg-[var(--primary)] hover:opacity-95 text-white font-bold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                                >
                                    {loading ? (
                                        <span className="animate-pulse">Enviando...</span>
                                    ) : (
                                        <>
                                            <span>Enviar código de verificação</span>
                                            <Send className="w-4 h-4" />
                                        </>
                                    )}
                                </button>
                            </form>

                            <p className="text-xs text-[var(--on-surface-variant)] leading-relaxed bg-[var(--surface)] border border-[var(--outline)] rounded-xl p-3">
                                Por privacidade e segurança (LGPD), não confirmamos publicamente se um e-mail possui cadastro ativo.
                            </p>
                        </section>
                    )}

                    {/* Etapa 2: Validar Código e Definir Nova Senha */}
                    {step === 2 && (
                        <section className="flex flex-col gap-5">
                            <div className="flex flex-col gap-1.5">
                                <h2 className="text-2xl font-extrabold text-[var(--on-surface)] tracking-tight">
                                    Definir nova senha
                                </h2>
                                <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed">
                                    {recoverySessionReady
                                        ? 'Sua sessão de recuperação foi validada. Crie uma nova senha segura para acessar sua conta.'
                                        : 'Digite o código enviado para seu e-mail e crie uma nova senha de acesso.'}
                                </p>
                            </div>

                            <form onSubmit={handleStep2Submit} className="flex flex-col gap-4" noValidate>
                                {!recoverySessionReady && (
                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="rec-code" className="text-xs font-bold text-[var(--on-surface)]">
                                            Código de 6 dígitos
                                        </label>
                                        <input
                                            id="rec-code"
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            value={code}
                                            onChange={(e) => setCode(onlyDigits(e.target.value).slice(0, 6))}
                                            placeholder="000000"
                                            className="w-full min-h-[48px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl px-4 py-2.5 text-xl font-black text-center tracking-[0.35em] text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] tabular-nums"
                                        />
                                    </div>
                                )}

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="rec-new-pass" className="text-xs font-bold text-[var(--on-surface)]">
                                        Nova senha
                                    </label>
                                    <div className="relative">
                                        <input
                                            id="rec-new-pass"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="new-password"
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            placeholder="Mínimo 8 caracteres"
                                            className="w-full min-h-[44px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl px-3.5 pr-10 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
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
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="rec-confirm-pass" className="text-xs font-bold text-[var(--on-surface)]">
                                        Confirmar nova senha
                                    </label>
                                    <input
                                        id="rec-confirm-pass"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="Repita a nova senha"
                                        className="w-full min-h-[44px] bg-[var(--surface)] border border-[var(--outline)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
                                        required
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full min-h-[46px] bg-[var(--primary)] hover:opacity-95 text-white font-bold text-sm py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                                >
                                    {loading ? (
                                        <span className="animate-pulse">Salvando...</span>
                                    ) : (
                                        <>
                                            <span>Salvar nova senha</span>
                                            <Check className="w-4 h-4" />
                                        </>
                                    )}
                                </button>
                            </form>
                        </section>
                    )}

                    {!recoverySessionReady && (
                        <div className="border-t border-[var(--outline)] pt-4 flex items-center justify-between gap-2 text-xs">
                            <span className="text-[var(--on-surface-variant)]">Não recebeu o e-mail?</span>
                            <button
                                type="button"
                                disabled={cooldown > 0 || loading}
                                onClick={() => (step === 1 ? sendResetRequest() : setStep(1))}
                                className="font-bold text-[var(--accent)] hover:underline disabled:opacity-50 cursor-pointer"
                            >
                                {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
                            </button>
                        </div>
                    )}
                </div>
            </main>

            {/* Rodapé */}
            <footer className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 border-t border-[var(--outline)] pt-6 text-xs font-semibold text-[var(--on-surface-variant)]">
                <span>AgroGB • Segurança e Autenticação</span>
                <span>Suporte: atendimento@agrogb.com.br</span>
            </footer>
        </div>
    );
}
