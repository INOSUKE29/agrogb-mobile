import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Lock,
    Mail,
    ArrowRight,
    ArrowLeft,
    ShieldCheck,
    Eye,
    EyeOff,
    User,
    Phone,
    Leaf,
    CheckCircle2,
    UserPlus,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import {
    isValidEmail,
    isValidPhone,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
    translateFriendlyError,
} from '../../utils/formStandard';
import logo from '../../assets/logo.png';
import logoOficial from '../../assets/logo_oficial.png';

const ALLOWED_ROLES = new Set(['ADMIN', 'AGRONOMO', 'CLIENTE', 'AGRICULTOR', 'PRODUTOR']);
const REMEMBER_EMAIL_KEY = 'agrogb_remembered_email';

type AuthMode = 'login' | 'signup' | 'forgot';
type SignupRole = 'AGRICULTOR' | 'AGRONOMO';

export default function LoginScreen() {
    const navigate = useNavigate();
    const [mode, setMode] = useState<AuthMode>('login');

    // Login state
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);

    // Signup state
    const [signupName, setSignupName] = useState('');
    const [signupEmail, setSignupEmail] = useState('');
    const [signupPhone, setSignupPhone] = useState('');
    const [signupPassword, setSignupPassword] = useState('');
    const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
    const [signupRole, setSignupRole] = useState<SignupRole>('AGRICULTOR');
    const [showSignupPassword, setShowSignupPassword] = useState(false);

    // Forgot password state
    const [forgotEmail, setForgotEmail] = useState('');

    // Feedback state
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        try {
            const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
            if (savedEmail) {
                setEmail(savedEmail);
                setRememberMe(true);
            }
        } catch {
            // Ignora erro de acesso ao localStorage
        }
    }, []);

    const switchMode = (nextMode: AuthMode) => {
        setErrorMsg('');
        setSuccessMsg('');
        if (nextMode === 'forgot' && email) {
            setForgotEmail(email);
        }
        setMode(nextMode);
    };

    const executeLogin = async (targetEmail: string, targetPassword: string) => {
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.production e gere o instalador novamente.');
            return;
        }

        const cleanEmail = normalizeEmail(targetEmail);
        if (!isValidEmail(cleanEmail)) {
            setErrorMsg('Informe um endereço de e-mail válido.');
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
                password: targetPassword,
            });

            if (error) throw error;

            if (data.user) {
                const { data: profile, error: profileError } = await supabase
                    .from('profiles')
                    .select('role')
                    .eq('id', data.user.id)
                    .single();

                if (profileError) {
                    console.error('Erro ao ler profile:', profileError);
                    setErrorMsg(translateFriendlyError(profileError));
                    await supabase.auth.signOut();
                    return;
                }

                if (!profile) {
                    setErrorMsg('Nenhum perfil encontrado para este usuário. Contate o suporte ou conclua seu cadastro.');
                    await supabase.auth.signOut();
                    return;
                }

                const normalizedRole = String(profile.role || '').toUpperCase();
                if (!ALLOWED_ROLES.has(normalizedRole)) {
                    setErrorMsg('Seu cadastro ainda está aguardando liberação de acesso.');
                    await supabase.auth.signOut();
                    return;
                }

                navigate('/dashboard');
            }
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        await executeLogin(email, password);
    };

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.production.');
            return;
        }

        setErrorMsg('');
        setSuccessMsg('');

        const cleanName = normalizeUpperText(signupName);
        const cleanEmail = normalizeEmail(signupEmail);
        const cleanPhone = signupPhone.trim() ? maskPhone(signupPhone) : '';

        if (cleanName.length < 3) {
            setErrorMsg('Informe seu nome completo (mínimo 3 letras).');
            return;
        }
        if (!isValidEmail(cleanEmail)) {
            setErrorMsg('Informe um e-mail válido.');
            return;
        }
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            setErrorMsg('Informe um telefone/WhatsApp válido com DDD.');
            return;
        }
        if (signupPassword.length < 8) {
            setErrorMsg('A senha deve ter no mínimo 8 caracteres.');
            return;
        }
        if (signupPassword !== signupConfirmPassword) {
            setErrorMsg('A confirmação de senha não confere.');
            return;
        }

        setLoading(true);
        try {
            const { data: authData, error: authErr } = await supabase.auth.signUp({
                email: cleanEmail,
                password: signupPassword,
                options: {
                    data: {
                        nome_completo: cleanName,
                        full_name: cleanName,
                        role: signupRole,
                        nivel: signupRole,
                        telefone: cleanPhone || null,
                    },
                },
            });

            if (authErr) throw authErr;

            const userId = authData?.user?.id;
            if (!userId) {
                throw new Error('Não foi possível concluir o cadastro.');
            }

            // Quando o projeto não exige confirmação de e-mail, a sessão já vem ativa
            if (authData.session) {
                const { error: profileErr } = await supabase.from('profiles').upsert({
                    id: userId,
                    email: cleanEmail,
                    username: cleanEmail.split('@')[0],
                    nome_completo: cleanName,
                    full_name: cleanName,
                    role: signupRole,
                    telefone: cleanPhone || null,
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'id' });

                if (profileErr) {
                    console.warn('Aviso ao atualizar perfil no cadastro:', profileErr);
                }

                if (['CLIENTE', 'AGRICULTOR', 'PRODUTOR'].includes(String(signupRole || '').toUpperCase())) {
                    const { error: clienteErr } = await supabase.from('clientes').upsert({
                        id: userId,
                        nome: cleanName,
                        email: cleanEmail,
                    }, { onConflict: 'id' });
                    if (clienteErr) {
                        console.warn('Aviso ao registrar cliente no cadastro:', clienteErr);
                    }
                }

                navigate('/dashboard');
                return;
            }

            // Caso o Supabase exija confirmação de e-mail
            setEmail(cleanEmail);
            setSuccessMsg('Conta criada com sucesso! Verifique sua caixa de entrada para confirmar o e-mail e depois faça login.');
            setSignupPassword('');
            setSignupConfirmPassword('');
            setMode('login');
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSupabaseConfigured) {
            setErrorMsg('Servidor não configurado neste build.');
            return;
        }

        const cleanEmail = normalizeEmail(forgotEmail);
        if (!isValidEmail(cleanEmail)) {
            setErrorMsg('Informe um e-mail válido para recuperação.');
            return;
        }

        setLoading(true);
        setErrorMsg('');
        setSuccessMsg('');

        try {
            const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
            if (error) throw error;

            setSuccessMsg('Se o e-mail estiver cadastrado, enviamos as instruções de recuperação de senha.');
        } catch (error: unknown) {
            setErrorMsg(translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    const headerTitle =
        mode === 'signup'
            ? 'Criar Conta'
            : mode === 'forgot'
                ? 'Recuperar Senha'
                : 'Bem-vindo(a)';

    const headerSubtitle =
        mode === 'signup'
            ? 'Preencha seus dados para começar no AgroGB'
            : mode === 'forgot'
                ? 'Enviaremos um link de redefinição para o seu e-mail'
                : 'Acesse sua conta para continuar';

    return (
        <div className="flex flex-row-reverse min-h-screen relative overflow-y-auto transition-colors duration-1000 bg-[#06111C]">

            {/* BACKGROUND GLOBAL */}
            <img src="./hero_agrogb.jpg" alt="Agro Background" className="fixed inset-0 w-full h-full object-cover opacity-45 z-0 blur-[2px]" />
            <div className="fixed inset-0 bg-[#06111C]/60 z-0" />
            <div className="fixed inset-0 opacity-10 z-0" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
            <div className="fixed top-1/4 left-1/4 w-96 h-96 bg-green-500/10 rounded-full blur-[120px] animate-pulse z-0" style={{ animationDuration: '7s' }} />

            {/* PAINEL HERO (DIREITA) */}
            <div className="hidden lg:flex lg:w-1/2 relative z-10">
                <div className="sticky top-0 h-screen w-full flex flex-col justify-center items-center p-16 text-center">
                    <div className="w-60 h-60 rounded-3xl flex items-center justify-center mb-8 p-4 overflow-hidden shadow-2xl shadow-emerald-500/20 border border-white/15 backdrop-blur-md bg-[#0B1726]/70 transition-all duration-500 hover:scale-105">
                        <img src={logoOficial} alt="AgroGB Logo Oficial" className="w-full h-full object-contain drop-shadow-xl" />
                    </div>
                    <h1 className="text-5xl font-black text-gray-900 dark:text-white mb-6 leading-tight drop-shadow-2xl">
                        AgroGB <span className="text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-emerald-500 drop-shadow-none">Pro</span>
                    </h1>
                    <p className="text-[var(--color-muted)] text-xl font-medium max-w-md mx-auto leading-relaxed">
                        Plataforma de alta performance para agricultores, agrônomos e gestores de produção agrícola.
                    </p>

                    <div className="mt-12 flex items-center gap-3 px-6 py-3 rounded-full border border-white/10 bg-[rgba(18,30,45,0.4)] backdrop-blur-md">
                        <ShieldCheck className="w-5 h-5 text-[#19B34A]" />
                        <span className="text-sm font-semibold text-white/90 tracking-wide uppercase">Ambiente Seguro e Criptografado</span>
                    </div>
                </div>
            </div>

            {/* PAINEL DO FORMULÁRIO */}
            <div className="flex flex-1 flex-col justify-center items-center p-6 sm:p-8 lg:p-16 relative z-10">
                <div className="w-full max-w-md relative">
                    {/* Logo Mobile */}
                    <div className="flex lg:hidden flex-col items-center mb-8">
                        <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4 overflow-hidden shadow-lg border border-[var(--color-primary)]/20">
                            <img src={logo} alt="AgroGB Logo" className="w-full h-full object-cover" />
                        </div>
                        <h2 className="text-2xl font-black text-white tracking-tight">AgroGB <span className="text-[var(--color-primary)]">Pro</span></h2>
                        <p className="text-[var(--color-muted)] text-sm font-medium mt-1">{headerSubtitle}</p>
                    </div>

                    <div className="hidden lg:flex flex-col items-center mb-8">
                        <h2 className="text-3xl font-black text-white tracking-tight">{headerTitle}</h2>
                        <p className="text-[var(--color-muted)] text-base font-medium mt-2 text-center">{headerSubtitle}</p>
                    </div>

                    {/* MODO LOGIN */}
                    {mode === 'login' && (
                        <form onSubmit={handleLogin} className="p-8 rounded-3xl flex flex-col gap-5 animate-fade-in relative z-10" style={{ background: 'rgba(18,30,45,0.65)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.10)' }}>

                            {errorMsg && (
                                <div role="alert" className="p-4 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 rounded-xl flex items-center gap-3">
                                    <ShieldCheck className="w-5 h-5 text-[var(--color-danger)] shrink-0" />
                                    <span className="text-sm font-medium text-[var(--color-danger)]">{errorMsg}</span>
                                </div>
                            )}

                            {successMsg && (
                                <div role="status" className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                    <span className="text-sm font-medium text-emerald-300">{successMsg}</span>
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label htmlFor="login-email" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">E-mail</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="login-email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="seuemail@fazenda.com"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[16px] h-[56px] pl-12 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                <label htmlFor="login-password" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Senha de Acesso</label>
                                <div className="relative">
                                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="login-password"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[16px] h-[56px] pl-12 pr-12 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                        title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-gray-300 hover:text-white focus:outline-none transition-colors cursor-pointer"
                                    >
                                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center justify-between px-1">
                                <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                                    <input
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={(e) => setRememberMe(e.target.checked)}
                                        className="w-4 h-4 rounded accent-[#19B34A] cursor-pointer"
                                    />
                                    <span className="text-sm font-medium text-white group-hover:text-[#19B34A] transition-colors">Lembrar de mim</span>
                                </label>
                                <button
                                    type="button"
                                    onClick={() => switchMode('forgot')}
                                    className="text-sm font-medium text-[#19B34A] hover:text-[#2BD76D] transition-colors cursor-pointer"
                                >
                                    Esqueci minha senha
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="mt-1 w-full btn-premium py-4 px-4 flex items-center justify-center gap-2 disabled:opacity-70 group cursor-pointer"
                            >
                                {loading ? (
                                    <span className="animate-pulse">Autenticando...</span>
                                ) : (
                                    <>
                                        <span className="uppercase tracking-widest text-sm">Entrar no Sistema</span>
                                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>

                            <div className="pt-3 border-t border-white/10 text-center">
                                <p className="text-sm text-[var(--color-muted)] mb-3">Ainda não tem acesso ao AgroGB?</p>
                                <button
                                    type="button"
                                    onClick={() => switchMode('signup')}
                                    className="w-full py-3.5 px-4 rounded-[14px] border border-[#19B34A]/50 bg-[#19B34A]/10 hover:bg-[#19B34A]/20 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                                >
                                    <UserPlus className="w-4 h-4 text-[#2BD76D]" />
                                    <span>Criar Conta Gratuita</span>
                                </button>
                            </div>
                        </form>
                    )}

                    {/* MODO CRIAR CONTA */}
                    {mode === 'signup' && (
                        <form onSubmit={handleSignup} className="p-7 rounded-3xl flex flex-col gap-4 animate-fade-in relative z-10" style={{ background: 'rgba(18,30,45,0.65)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.10)' }}>

                            {errorMsg && (
                                <div role="alert" className="p-3.5 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 rounded-xl flex items-center gap-3">
                                    <ShieldCheck className="w-5 h-5 text-[var(--color-danger)] shrink-0" />
                                    <span className="text-sm font-medium text-[var(--color-danger)]">{errorMsg}</span>
                                </div>
                            )}

                            {/* Perfil de Acesso */}
                            <div className="flex flex-col gap-2">
                                <span className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Perfil de Acesso</span>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setSignupRole('AGRICULTOR')}
                                        className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-sm transition-all cursor-pointer ${
                                            signupRole === 'AGRICULTOR'
                                                ? 'border-[#19B34A] bg-[#19B34A]/20 text-white'
                                                : 'border-white/10 bg-[rgba(10,15,25,0.4)] text-gray-300 hover:border-white/25'
                                        }`}
                                    >
                                        <User className="w-4 h-4 text-[#2BD76D]" />
                                        <span>Agricultor</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSignupRole('AGRONOMO')}
                                        className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-sm transition-all cursor-pointer ${
                                            signupRole === 'AGRONOMO'
                                                ? 'border-[#19B34A] bg-[#19B34A]/20 text-white'
                                                : 'border-white/10 bg-[rgba(10,15,25,0.4)] text-gray-300 hover:border-white/25'
                                        }`}
                                    >
                                        <Leaf className="w-4 h-4 text-[#2BD76D]" />
                                        <span>Agrônomo</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="signup-name" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Nome Completo</label>
                                <div className="relative">
                                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="signup-name"
                                        type="text"
                                        value={signupName}
                                        onChange={(e) => setSignupName(e.target.value)}
                                        placeholder="João da Silva"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[14px] h-[50px] pl-12 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="signup-email" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">E-mail</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="signup-email"
                                        type="email"
                                        value={signupEmail}
                                        onChange={(e) => setSignupEmail(e.target.value)}
                                        placeholder="seuemail@fazenda.com"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[14px] h-[50px] pl-12 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="signup-phone" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Telefone / WhatsApp (opcional)</label>
                                <div className="relative">
                                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="signup-phone"
                                        type="tel"
                                        value={signupPhone}
                                        onChange={(e) => setSignupPhone(maskPhone(e.target.value))}
                                        placeholder="(62) 99999-9999"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[14px] h-[50px] pl-12 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="signup-password" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Senha</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white" />
                                        <input
                                            id="signup-password"
                                            type={showSignupPassword ? 'text' : 'password'}
                                            value={signupPassword}
                                            onChange={(e) => setSignupPassword(e.target.value)}
                                            placeholder="Mín. 8 chars"
                                            className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[14px] h-[50px] pl-10 pr-10 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowSignupPassword((prev) => !prev)}
                                            aria-label={showSignupPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-gray-300 hover:text-white cursor-pointer"
                                        >
                                            {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        </button>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="signup-confirm-password" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">Confirmar Senha</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white" />
                                        <input
                                            id="signup-confirm-password"
                                            type={showSignupPassword ? 'text' : 'password'}
                                            value={signupConfirmPassword}
                                            onChange={(e) => setSignupConfirmPassword(e.target.value)}
                                            placeholder="Repita a senha"
                                            className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[14px] h-[50px] pl-10 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                            required
                                        />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="mt-1 w-full btn-premium py-3.5 px-4 flex items-center justify-center gap-2 disabled:opacity-70 group cursor-pointer"
                            >
                                {loading ? (
                                    <span className="animate-pulse">Criando conta...</span>
                                ) : (
                                    <>
                                        <span className="uppercase tracking-widest text-sm">Criar Minha Conta</span>
                                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => switchMode('login')}
                                className="w-full py-2.5 text-sm font-medium text-gray-300 hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Já tenho conta — Voltar ao login</span>
                            </button>
                        </form>
                    )}

                    {/* MODO RECUPERAR SENHA */}
                    {mode === 'forgot' && (
                        <form onSubmit={handleForgotPassword} className="p-8 rounded-3xl flex flex-col gap-5 animate-fade-in relative z-10" style={{ background: 'rgba(18,30,45,0.65)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(255,255,255,0.10)' }}>

                            {errorMsg && (
                                <div role="alert" className="p-4 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 rounded-xl flex items-center gap-3">
                                    <ShieldCheck className="w-5 h-5 text-[var(--color-danger)] shrink-0" />
                                    <span className="text-sm font-medium text-[var(--color-danger)]">{errorMsg}</span>
                                </div>
                            )}

                            {successMsg && (
                                <div role="status" className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                    <span className="text-sm font-medium text-emerald-300">{successMsg}</span>
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label htmlFor="forgot-email" className="text-xs font-bold text-[var(--color-muted)] uppercase tracking-wider pl-1">E-mail Cadastrado</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white" />
                                    <input
                                        id="forgot-email"
                                        type="email"
                                        value={forgotEmail}
                                        onChange={(e) => setForgotEmail(e.target.value)}
                                        placeholder="seuemail@fazenda.com"
                                        className="w-full bg-[rgba(10,15,25,0.4)] border border-[rgba(255,255,255,0.08)] rounded-[16px] h-[56px] pl-12 pr-4 text-white placeholder-gray-400 focus:outline-none focus:border-[#19B34A] focus:ring-1 focus:ring-[#19B34A] transition-all"
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full btn-premium py-4 px-4 flex items-center justify-center gap-2 disabled:opacity-70 group cursor-pointer"
                            >
                                {loading ? (
                                    <span className="animate-pulse">Enviando...</span>
                                ) : (
                                    <>
                                        <span className="uppercase tracking-widest text-sm">Enviar Link de Recuperação</span>
                                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => switchMode('login')}
                                className="w-full py-2.5 text-sm font-medium text-gray-300 hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Voltar para o login</span>
                            </button>
                        </form>
                    )}

                    <p className="text-center text-[var(--color-muted)] text-xs mt-8 font-medium">
                        AgroGB Management System &copy; 2026<br />
                        Versão 2.0.0 Desktop
                    </p>
                </div>
            </div>
        </div>
    );
}
