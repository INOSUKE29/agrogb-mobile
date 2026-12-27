import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowRight,
    Check,
    FlaskConical,
    Lock,
    LogOut,
    Moon,
    ShieldCheck,
    Sprout,
    Sun,
    UserCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeProvider';
import { supabase } from '../../services/supabase';
import { translateFriendlyError } from '../../utils/formStandard';
import logoOficial from '../../assets/logo_oficial.png';

type PortalRole = 'ADMIN' | 'AGRONOMO' | 'CLIENTE';

interface PortalSelectorScreenProps {
    onSelectPortal?: (portal: PortalRole) => void;
}

interface ProfileSummary {
    displayName: string;
    propertyName: string;
}

export default function PortalSelectorScreen({ onSelectPortal }: PortalSelectorScreenProps) {
    const navigate = useNavigate();
    const {
        user,
        role,
        isProducer,
        isAgronomist,
        canSwitchMode,
        hasPermission,
        switchMode,
        signOut,
    } = useAuth();
    const { resolvedTheme, setTheme } = useTheme();

    const [profileSummary, setProfileSummary] = useState<ProfileSummary>({
        displayName: '',
        propertyName: '',
    });
    const [switchingPortal, setSwitchingPortal] = useState<PortalRole | null>(null);

    const normalizedRole = String(role || '').toUpperCase();
    const isAdmin = normalizedRole === 'ADMIN' || hasPermission('view_all_clients');
    const canAccessProducer =
        isAdmin ||
        canSwitchMode ||
        isProducer ||
        ['CLIENTE', 'AGRICULTOR', 'PRODUTOR'].includes(normalizedRole);
    const canAccessAgronomist =
        isAdmin || canSwitchMode || (isAgronomist && normalizedRole === 'AGRONOMO');
    const canAccessAdmin = isAdmin;

    useEffect(() => {
        let mounted = true;
        const loadProfile = async () => {
            if (!user?.id) return;
            const { data } = await supabase
                .from('profiles')
                .select('nome_completo, full_name, propriedade_nome')
                .eq('id', user.id)
                .maybeSingle();

            if (mounted && data) {
                setProfileSummary({
                    displayName: String(data.nome_completo || data.full_name || '').trim(),
                    propertyName: String(data.propriedade_nome || '').trim(),
                });
            }
        };
        loadProfile();
        return () => {
            mounted = false;
        };
    }, [user?.id]);

    const handleEnterPortal = async (portal: PortalRole) => {
        if (portal === 'ADMIN' && !canAccessAdmin) return;
        if (portal === 'AGRONOMO' && !canAccessAgronomist) return;
        if (portal === 'CLIENTE' && !canAccessProducer) return;

        setSwitchingPortal(portal);
        try {
            if (!isAdmin && canSwitchMode && (portal === 'CLIENTE' || portal === 'AGRONOMO')) {
                await switchMode(portal === 'AGRONOMO' ? 'AGRONOMO' : 'PRODUTOR');
            }

            if (onSelectPortal) {
                onSelectPortal(portal);
                return;
            }

            if (portal === 'ADMIN') navigate('/dashboard/admin');
            else if (portal === 'AGRONOMO') navigate('/dashboard/agronomo');
            else navigate('/dashboard/cliente');
        } catch (err) {
            toast.error(translateFriendlyError(err));
        } finally {
            setSwitchingPortal(null);
        }
    };

    const handleLogout = async () => {
        await signOut();
        navigate('/');
    };

    const displayName =
        profileSummary.displayName || user?.user_metadata?.full_name || user?.email || 'Usuário AgroGB';
    const roleSubtitle = isAdmin
        ? 'Acesso Administrativo'
        : canSwitchMode
            ? 'Acesso Multi-Portal'
            : normalizedRole === 'AGRONOMO'
                ? 'Agrônomo Consultor'
                : 'Produtor Rural';

    const portals: Array<{
        id: PortalRole;
        badge: string;
        title: string;
        description: string;
        highlights: string[];
        cta: string;
        allowed: boolean;
        icon: React.ElementType;
    }> = [
        {
            id: 'CLIENTE',
            badge: 'Operacional',
            title: 'Portal do Produtor',
            description:
                'Painel completo da propriedade com talhões, plantio, colheita, estoque de insumos, vendas e fluxo financeiro.',
            highlights: [
                'Talhões, manejo e apontamentos de colheita',
                'Fluxo de caixa, compras e vendas integrados',
            ],
            cta: 'Acessar Portal do Produtor',
            allowed: canAccessProducer,
            icon: Sprout,
        },
        {
            id: 'AGRONOMO',
            badge: 'Consultoria Técnica',
            title: 'Portal do Agrônomo',
            description:
                'Carteira de clientes, agenda de visitas técnicas, monitoramentos de campo, análises e emissão de receituários.',
            highlights: [
                'Sigilo financeiro RBAC em todo o portal',
                'Bioestimulantes, Nutrição Mineral e Saúde Animal',
            ],
            cta: 'Acessar Portal do Agrônomo',
            allowed: canAccessAgronomist,
            icon: FlaskConical,
        },
        {
            id: 'ADMIN',
            badge: 'Governança',
            title: 'Portal Administrativo',
            description:
                'Gestão de usuários, perfis de permissão, planos, biblioteca técnica global e acompanhamento geral da plataforma.',
            highlights: [
                'Controle de usuários, CREA e permissões',
                'Biblioteca global e gestão de planos',
            ],
            cta: 'Acessar Administração',
            allowed: canAccessAdmin,
            icon: ShieldCheck,
        },
    ];

    return (
        <div className="min-h-screen w-full overflow-y-auto bg-[var(--surface)] text-[var(--on-surface)] flex flex-col justify-between gap-8 p-6 lg:p-10 transition-colors duration-200">
            {/* Cabeçalho */}
            <header className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-[var(--outline)] pb-6">
                <div className="flex items-center gap-4">
                    <img src={logoOficial} alt="AgroGB" className="h-10 w-auto object-contain" />
                    {profileSummary.propertyName && (
                        <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[var(--surface-container)] border border-[var(--outline)] text-xs font-bold text-[var(--on-surface-variant)]">
                            {profileSummary.propertyName}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setTheme(resolvedTheme === 'light' ? 'dark' : 'light')}
                        aria-label="Alternar tema claro ou escuro"
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)] text-[var(--on-surface)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                        {resolvedTheme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    </button>
                    <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[var(--surface-container)] border border-[var(--outline)]">
                        <UserCircle2 className="w-5 h-5 text-[var(--accent)] shrink-0" />
                        <div className="flex flex-col leading-tight">
                            <span className="text-xs font-bold text-[var(--on-surface)] max-w-[180px] truncate">
                                {displayName}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--on-surface-variant)]">
                                {roleSubtitle}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--outline)] hover:border-red-500/60 text-xs font-bold text-[var(--on-surface)] transition-colors cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                        Sair
                    </button>
                </div>
            </header>

            {/* Seleção de Portais */}
            <main className="w-full max-w-6xl mx-auto flex flex-col gap-8 animate-fade-in">
                <div className="flex flex-col gap-2 max-w-2xl">
                    <h1 className="text-3xl font-black text-[var(--on-surface)] tracking-tight">
                        Selecione o portal de acesso
                    </h1>
                    <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed">
                        Escolha o ambiente operacional conforme sua permissão. Você pode alternar entre portais autorizados a qualquer momento.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                    {portals.map((portal) => {
                        const Icon = portal.icon;
                        const isBusy = switchingPortal === portal.id;
                        return (
                            <article
                                key={portal.id}
                                className={`bg-[var(--surface-container)] border rounded-2xl p-6 flex flex-col justify-between gap-6 transition-all ${
                                    portal.allowed
                                        ? 'border-[var(--outline)] hover:border-[var(--accent)] shadow-sm'
                                        : 'border-[var(--outline)] opacity-60'
                                }`}
                            >
                                <div className="flex flex-col gap-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="w-12 h-12 rounded-xl bg-[var(--primary)]/15 border border-[var(--outline)] flex items-center justify-center">
                                            <Icon className="w-6 h-6 text-[var(--accent)]" />
                                        </div>
                                        <span
                                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                                portal.allowed
                                                    ? 'bg-[var(--primary)]/15 text-[var(--accent)]'
                                                    : 'bg-[var(--surface-elevated)] text-[var(--on-surface-variant)] inline-flex items-center gap-1'
                                            }`}
                                        >
                                            {!portal.allowed && <Lock className="w-3 h-3" />}
                                            {portal.allowed ? portal.badge : 'Sem permissão'}
                                        </span>
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <h2 className="text-xl font-extrabold text-[var(--on-surface)] tracking-tight">
                                            {portal.title}
                                        </h2>
                                        <p className="text-sm text-[var(--on-surface-variant)] leading-relaxed">
                                            {portal.description}
                                        </p>
                                    </div>

                                    <ul className="flex flex-col gap-2 pt-3 border-t border-[var(--outline)]">
                                        {portal.highlights.map((text) => (
                                            <li
                                                key={text}
                                                className="flex items-start gap-2 text-xs font-medium text-[var(--on-surface-variant)]"
                                            >
                                                <Check className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                                                <span>{text}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <button
                                    type="button"
                                    disabled={!portal.allowed || switchingPortal !== null}
                                    onClick={() => handleEnterPortal(portal.id)}
                                    className={`w-full min-h-[44px] py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                                        portal.allowed
                                            ? 'bg-[var(--primary)] hover:opacity-95 text-white cursor-pointer'
                                            : 'bg-[var(--surface-elevated)] border border-[var(--outline)] text-[var(--on-surface-variant)] cursor-not-allowed'
                                    }`}
                                >
                                    <span>
                                        {!portal.allowed
                                            ? 'Acesso restrito ao perfil'
                                            : isBusy
                                                ? 'Abrindo portal...'
                                                : portal.cta}
                                    </span>
                                    {portal.allowed && !isBusy && <ArrowRight className="w-4 h-4" />}
                                </button>
                            </article>
                        );
                    })}
                </div>

                {isAdmin && (
                    <section className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                                <ShieldCheck className="w-5 h-5 text-amber-500" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-bold text-[var(--on-surface)]">
                                    Modo Inspeção de Portais (Admin)
                                </span>
                                <span className="text-xs text-[var(--on-surface-variant)]">
                                    Como administrador, você pode alternar entre os três portais para inspeção e suporte usando sempre os dados reais da sua sessão.
                                </span>
                            </div>
                        </div>
                    </section>
                )}
            </main>

            {/* Rodapé */}
            <footer className="w-full max-w-6xl mx-auto border-t border-[var(--outline)] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-[var(--on-surface-variant)]">
                <span>AgroGB • Seletor Unificado de Portais</span>
                <span>Versão Web Desktop</span>
            </footer>
        </div>
    );
}
