import React, { useEffect, useState } from 'react';
import {
    User,
    Shield,
    Monitor,
    Key,
    Bell,
    Save,
    Type,
    Wifi,
    FileDown,
    Trash2,
    Settings as SettingsIcon,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import SearchableSelect from '../../components/common/SearchableSelect';
import { Switch } from '../../components/ui/Switch';
import { Card } from '../../components/ui/Card';
import { Avatar } from '../../components/ui/Avatar';
import { useTheme, type FontScale } from '../../contexts/ThemeProvider';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import {
    ADDRESS_TYPES,
    type AddressType,
    buildNormalizedAddress,
    formatCreaNumber,
    formatUfInput,
    formatUpperInput,
    getCreaTransparencyBadge,
    isValidCep,
    isValidCpfCnpj,
    isValidPhone,
    maskCep,
    maskCpfCnpj,
    maskPhone,
    normalizeUpperText,
    onlyDigits,
    translateFriendlyError,
    validateAddress,
    validateCrea,
} from '../../utils/formStandard';

const DESKTOP_PREFS_KEY = 'agrogb-desktop-prefs';

interface DesktopPrefs {
    language: string;
    defaultUnit: string;
    activeSeason: string;
    notificationsEnabled: boolean;
}

const DEFAULT_PREFS: DesktopPrefs = {
    language: 'pt-BR',
    defaultUnit: 'kg',
    activeSeason: '2025/26',
    notificationsEnabled: true,
};

const FONT_SCALE_OPTIONS: Array<{ value: FontScale; label: string; desc: string; sample: string }> = [
    { value: 'compact', label: 'Compacto', desc: '13px • Mais dados na tela', sample: 'Aa' },
    { value: 'normal', label: 'Padrão (Slim)', desc: '14px • Equilibrado', sample: 'Aa' },
    { value: 'comfortable', label: 'Confortável', desc: '15.5px • Leitura suave', sample: 'Aa' },
    { value: 'large', label: 'Grande', desc: '17px • Alta legibilidade', sample: 'Aa' },
];

export default function SettingsScreen() {
    const [activeTab, setActiveTab] = useState<'conta' | 'aparencia' | 'seguranca' | 'sistema'>('conta');
    const { theme, setTheme, fontScale, setFontScale } = useTheme();
    const { user, role, isAgronomist: hasAgronomistProfile, creaStatus, signOut } = useAuth();

    // Perfil
    const [fullName, setFullName] = useState('');
    const [cpfCnpj, setCpfCnpj] = useState('');
    const [phone, setPhone] = useState('');
    const [creaNumero, setCreaNumero] = useState('');
    const [creaUf, setCreaUf] = useState('');
    const [tipoEndereco, setTipoEndereco] = useState<AddressType>(ADDRESS_TYPES.RURAL);
    const [propriedadeNome, setPropriedadeNome] = useState('');
    const [bairroComunidade, setBairroComunidade] = useState('');
    const [referenciaRural, setReferenciaRural] = useState('');
    const [logradouro, setLogradouro] = useState('');
    const [numeroEndereco, setNumeroEndereco] = useState('');
    const [complemento, setComplemento] = useState('');
    const [cep, setCep] = useState('');
    const [cidade, setCidade] = useState('');
    const [uf, setUf] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);

    // Segurança
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [closingSessions, setClosingSessions] = useState(false);
    const [deleteConfirmWord, setDeleteConfirmWord] = useState('');
    const [deletingAccount, setDeletingAccount] = useState(false);

    // Preferências do Sistema
    const [prefs, setPrefs] = useState<DesktopPrefs>(() => {
        try {
            const raw = localStorage.getItem(DESKTOP_PREFS_KEY);
            return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
        } catch {
            return DEFAULT_PREFS;
        }
    });

    // Diagnóstico
    const [pingStatus, setPingStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');
    const [pingMs, setPingMs] = useState<number | null>(null);

    useEffect(() => {
        let mounted = true;
        const loadProfile = async () => {
            if (!user?.id) return;
            const metaName = (user.user_metadata?.full_name as string) || '';
            const metaPhone = (user.user_metadata?.phone as string) || '';
            if (mounted) {
                setFullName(metaName);
                setPhone(metaPhone);
            }

            const { data } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .maybeSingle();

            if (mounted && data) {
                setFullName(normalizeUpperText(data.nome_completo || data.full_name || metaName));
                setCpfCnpj(maskCpfCnpj(data.cpf_cnpj || ''));
                setPhone(maskPhone(data.telefone || metaPhone));
                setCreaNumero(formatCreaNumber(data.crea_numero || ''));
                setCreaUf(formatUfInput(data.crea_uf || ''));
                setTipoEndereco(data.tipo_endereco === ADDRESS_TYPES.URBANO ? ADDRESS_TYPES.URBANO : ADDRESS_TYPES.RURAL);
                setPropriedadeNome(normalizeUpperText(data.propriedade_nome || ''));
                setBairroComunidade(normalizeUpperText(data.bairro_comunidade || ''));
                setReferenciaRural(normalizeUpperText(data.referencia_rural || ''));
                setLogradouro(normalizeUpperText(data.endereco || ''));
                setNumeroEndereco(normalizeUpperText(data.numero_endereco || ''));
                setComplemento(normalizeUpperText(data.complemento || ''));
                setCep(maskCep(data.cep || ''));
                setCidade(normalizeUpperText(data.cidade || ''));
                setUf(formatUfInput(data.uf || ''));
            }
        };
        loadProfile();
        return () => {
            mounted = false;
        };
    }, [user]);

    const savePrefs = (next: DesktopPrefs) => {
        setPrefs(next);
        localStorage.setItem(DESKTOP_PREFS_KEY, JSON.stringify(next));
    };

    const isAgronomist = Boolean(hasAgronomistProfile || String(role || '').toUpperCase().includes('AGRONOMO'));
    const isRural = tipoEndereco === ADDRESS_TYPES.RURAL;

    const handleSaveAccount = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const authUser = sessionData?.session?.user;
        if (!authUser?.id) {
            toast.error('Sua sessão expirou por segurança. Faça login novamente.');
            return;
        }

        const cleanName = normalizeUpperText(fullName);
        if (cleanName.length < 3) {
            toast.error('Informe o nome completo com pelo menos 3 letras.');
            return;
        }
        if (onlyDigits(cpfCnpj).length > 0 && !isValidCpfCnpj(cpfCnpj)) {
            toast.error('CPF ou CNPJ inválido. Verifique os dígitos.');
            return;
        }
        if (onlyDigits(phone).length > 0 && !isValidPhone(phone)) {
            toast.error('Informe um telefone/WhatsApp válido com DDD.');
            return;
        }
        if (isAgronomist && (creaNumero || creaUf)) {
            const creaCheck = validateCrea(creaNumero, creaUf);
            if (!creaCheck.isValid) {
                toast.error(Object.values(creaCheck.errors)[0]);
                return;
            }
        }
        if (cidade || uf) {
            const addrCheck = validateAddress({
                tipoEndereco,
                cidade,
                uf,
                cep,
                propriedadeNome,
                bairroComunidade,
                referenciaRural,
                logradouro,
                numeroEndereco,
                complemento,
            });
            if (!addrCheck.isValid) {
                toast.error(Object.values(addrCheck.errors)[0]);
                return;
            }
        } else if (onlyDigits(cep).length > 0 && !isValidCep(cep)) {
            toast.error('CEP inválido. Use o formato 00000-000.');
            return;
        }

        setSavingProfile(true);
        try {
            const cleanPhone = maskPhone(phone);
            const cleanDoc = maskCpfCnpj(cpfCnpj);
            const normalizedAddr = buildNormalizedAddress({
                tipoEndereco,
                cidade,
                uf,
                cep,
                propriedadeNome,
                bairroComunidade,
                referenciaRural,
                logradouro,
                numeroEndereco,
                complemento,
            });

            const profilePayload = {
                id: authUser.id,
                email: (authUser.email || '').trim().toLowerCase(),
                nome_completo: cleanName,
                full_name: cleanName,
                telefone: cleanPhone,
                cpf_cnpj: cleanDoc || null,
                cidade: normalizedAddr.cidade || null,
                uf: normalizedAddr.uf || null,
                cep: normalizedAddr.cep || null,
                tipo_endereco: normalizedAddr.tipo_endereco,
                endereco: normalizedAddr.endereco || null,
                numero_endereco: normalizedAddr.numero_endereco || null,
                complemento: normalizedAddr.complemento || null,
                bairro_comunidade: normalizedAddr.bairro_comunidade || null,
                referencia_rural: normalizedAddr.referencia_rural || null,
                propriedade_nome: normalizedAddr.propriedade_nome || null,
                ...(isAgronomist
                    ? {
                        crea_numero: formatCreaNumber(creaNumero) || null,
                        crea_uf: formatUfInput(creaUf) || null,
                    }
                    : {}),
                updated_at: new Date().toISOString(),
            };

            const { error: profileError } = await supabase
                .from('profiles')
                .upsert(profilePayload, { onConflict: 'id' });

            if (profileError) throw profileError;

            const { error: authError } = await supabase.auth.updateUser({
                data: { full_name: cleanName, nome_completo: cleanName, phone: cleanPhone },
            });
            if (authError) throw authError;

            setFullName(cleanName);
            setPhone(cleanPhone);
            toast.success('Perfil atualizado com sucesso!');
        } catch (err: unknown) {
            toast.error(translateFriendlyError(err));
        } finally {
            setSavingProfile(false);
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword.length < 6) {
            toast.error('A nova senha deve ter no mínimo 6 caracteres.');
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.error('A confirmação não coincide com a nova senha.');
            return;
        }
        setSavingPassword(true);
        try {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
            setNewPassword('');
            setConfirmPassword('');
            toast.success('Senha atualizada com sucesso!');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao atualizar senha.';
            toast.error(msg);
        } finally {
            setSavingPassword(false);
        }
    };

    const handleCloseOtherSessions = async () => {
        setClosingSessions(true);
        try {
            const { error } = await supabase.auth.signOut({ scope: 'others' });
            if (error) throw error;
            toast.success('Todas as outras sessões foram encerradas.');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Não foi possível encerrar sessões.';
            toast.error(msg);
        } finally {
            setClosingSessions(false);
        }
    };

    const handleTestConnection = async () => {
        setPingStatus('checking');
        const start = performance.now();
        try {
            const { error } = await supabase.from('profiles').select('id').limit(1);
            if (error) throw error;
            setPingMs(Math.round(performance.now() - start));
            setPingStatus('online');
            toast.success('Conexão com o Supabase operando normalmente.');
        } catch {
            setPingMs(null);
            setPingStatus('offline');
            toast.error('Sem resposta do Supabase no momento.');
        }
    };

    const handleExportDiagnosticsPdf = () => {
        try {
            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, '0');
            const filename = `Diagnostico_AgroGB_Desktop_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.pdf`;
            const doc = new jsPDF({ unit: 'pt', format: 'a4' });
            let y = 48;

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(16);
            doc.setTextColor(21, 128, 61);
            doc.text('Relatorio de Diagnostico - AgroGB Desktop', 40, y);
            y += 26;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10.5);
            doc.setTextColor(15, 23, 42);

            const rows = [
                `Data/Hora: ${now.toLocaleString('pt-BR')}`,
                `Usuario: ${user?.email || 'Nao autenticado'}`,
                `Perfil (Role): ${role || 'N/A'}`,
                `Tema: ${theme}`,
                `Escala de Fonte: ${fontScale}`,
                `Idioma: ${prefs.language}`,
                `Unidade Padrao: ${prefs.defaultUnit}`,
                `Safra Ativa: ${prefs.activeSeason}`,
                `Notificacoes: ${prefs.notificationsEnabled ? 'Ativas' : 'Desativadas'}`,
                `Conexao Supabase: ${pingStatus === 'online' ? `Online (${pingMs}ms)` : pingStatus}`,
                `Rota Atual: ${window.location.href}`,
                `Ambiente: ${navigator.userAgent}`,
            ];

            for (const row of rows) {
                const lines = doc.splitTextToSize(row, 515);
                doc.text(lines, 40, y);
                y += lines.length * 15 + 4;
            }

            doc.save(filename);
            toast.success(`Diagnóstico exportado: ${filename}`);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao gerar PDF.';
            toast.error(msg);
        }
    };

    const handleClearCache = () => {
        const preservedKeys = new Set(['agrogb-ui-theme', 'agrogb-ui-font-scale', DESKTOP_PREFS_KEY]);
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && !preservedKeys.has(key) && !key.startsWith('sb-')) {
                localStorage.removeItem(key);
            }
        }
        toast.success('Cache temporário limpo sem encerrar sua sessão.');
    };

    const handleSaveCurrentTab = () => {
        if (activeTab === 'conta') {
            handleSaveAccount();
        } else {
            localStorage.setItem(DESKTOP_PREFS_KEY, JSON.stringify(prefs));
            toast.success('Preferências salvas com sucesso!');
        }
    };

    const avatarInitial = (fullName || user?.email || 'A').charAt(0).toUpperCase();

    return (
        <div className="animate-fade-in max-w-5xl mx-auto pb-10">
            {/* CABEÇALHO */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4 border-b border-[var(--color-border)] pb-5 pt-2">
                <div>
                    <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2.5">
                        <SettingsIcon className="w-6 h-6 text-emerald-500" />
                        Configurações
                    </h1>
                    <p className="text-sm text-gray-600 dark:text-[var(--color-muted)] font-medium mt-0.5">
                        Gerencie conta, tamanho de fonte, segurança e preferências do sistema.
                    </p>
                </div>

                {activeTab !== 'seguranca' && (
                    <Button
                        size="sm"
                        onClick={handleSaveCurrentTab}
                        disabled={savingProfile}
                        leftIcon={<Save className="w-4 h-4" />}
                    >
                        {savingProfile ? 'Salvando...' : 'Salvar Alterações'}
                    </Button>
                )}
            </div>

            <div className="flex flex-col md:flex-row gap-6">
                {/* MENU LATERAL DE CONFIG */}
                <aside className="w-full md:w-56 flex flex-col gap-1.5 flex-shrink-0">
                    {[
                        { id: 'conta' as const, label: 'Minha Conta', icon: User },
                        { id: 'aparencia' as const, label: 'Aparência & Fonte', icon: Type },
                        { id: 'seguranca' as const, label: 'Segurança', icon: Shield },
                        { id: 'sistema' as const, label: 'Sistema & Diagnóstico', icon: Monitor },
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all text-left cursor-pointer ${
                                    active
                                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                        : 'text-gray-600 dark:text-[var(--color-muted)] hover:bg-gray-100 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white border border-transparent'
                                }`}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                {tab.label}
                            </button>
                        );
                    })}
                </aside>

                {/* ÁREA DE CONTEÚDO DA ABA */}
                <Card className="flex-1 p-5 md:p-6 relative">
                    {activeTab === 'conta' && (
                        <div className="flex flex-col gap-5 animate-fade-in">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Perfil de Usuário</h2>

                            <div className="flex items-center gap-4">
                                <Avatar
                                    fallback={avatarInitial}
                                    size="lg"
                                    className="w-16 h-16 text-2xl border-2 border-emerald-500/30 shadow-lg"
                                />
                                <div>
                                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                                        {fullName || user?.email || 'Usuário AgroGB'}
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-[var(--color-muted)]">
                                        {user?.email} • Perfil: <strong className="text-emerald-400">{role || 'AGRICULTOR'}</strong>
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="Nome Completo"
                                    placeholder="EX.: JOÃO DA SILVA"
                                    value={fullName}
                                    onChange={(e) => setFullName(formatUpperInput(e.target.value))}
                                    onBlur={() => setFullName((v) => normalizeUpperText(v))}
                                />
                                <Input
                                    label="CPF ou CNPJ"
                                    placeholder="000.000.000-00 ou 00.000.000/0000-00"
                                    maxLength={18}
                                    value={cpfCnpj}
                                    onChange={(e) => setCpfCnpj(maskCpfCnpj(e.target.value))}
                                />
                                <Input
                                    label="E-mail"
                                    type="email"
                                    value={user?.email || ''}
                                    disabled
                                />
                                <Input
                                    label="Telefone / WhatsApp"
                                    placeholder="(00) 00000-0000"
                                    maxLength={15}
                                    value={phone}
                                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                                />
                                {isAgronomist && (
                                    <>
                                        <Input
                                            label="Número do CREA ou RNP"
                                            placeholder="EX.: 145892-D ou 0511311788"
                                            maxLength={20}
                                            value={creaNumero}
                                            onChange={(e) => setCreaNumero(formatCreaNumber(e.target.value))}
                                        />
                                        <Input
                                            label="UF do CREA"
                                            placeholder="MG"
                                            maxLength={2}
                                            value={creaUf}
                                            onChange={(e) => setCreaUf(formatUfInput(e.target.value))}
                                        />
                                        <div className="md:col-span-2 p-3 rounded-xl border border-sky-500/30 bg-sky-500/10 flex items-center justify-between gap-3 flex-wrap">
                                            <div>
                                                <p className="text-xs font-bold text-sky-400">
                                                    {getCreaTransparencyBadge(creaStatus, creaNumero, creaUf).badgeLabel}
                                                </p>
                                                <p className="text-xs text-gray-600 dark:text-slate-300 mt-0.5">
                                                    {getCreaTransparencyBadge(creaStatus, creaNumero, creaUf).disclaimer}
                                                </p>
                                            </div>
                                            <a
                                                href={getCreaTransparencyBadge(creaStatus, creaNumero, creaUf).publicLookupUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-xs font-bold text-emerald-400 underline"
                                            >
                                                Consultar no portal CONFEA ↗
                                            </a>
                                        </div>
                                    </>
                                )}
                                <Input
                                    label="Nível de Acesso"
                                    value={role || 'AGRICULTOR'}
                                    disabled
                                />
                            </div>

                            <div className="pt-2 border-t border-[var(--color-border)] space-y-4">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-[var(--color-muted)]">
                                        Endereço (Rural ou Urbano)
                                    </span>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setTipoEndereco(ADDRESS_TYPES.RURAL)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                                isRural
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-white/5 text-gray-400 border-white/10'
                                            }`}
                                        >
                                            ZONA RURAL
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setTipoEndereco(ADDRESS_TYPES.URBANO)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                                !isRural
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-white/5 text-gray-400 border-white/10'
                                            }`}
                                        >
                                            ZONA URBANA
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {isRural ? (
                                        <>
                                            <Input
                                                label="Propriedade / Sítio / Fazenda"
                                                placeholder="EX.: SÍTIO BOA VISTA"
                                                value={propriedadeNome}
                                                onChange={(e) => setPropriedadeNome(formatUpperInput(e.target.value))}
                                                onBlur={() => setPropriedadeNome((v) => normalizeUpperText(v))}
                                            />
                                            <Input
                                                label="Bairro Rural / Comunidade"
                                                placeholder="EX.: BAIRRO DOS RIBEIROS"
                                                value={bairroComunidade}
                                                onChange={(e) => setBairroComunidade(formatUpperInput(e.target.value))}
                                                onBlur={() => setBairroComunidade((v) => normalizeUpperText(v))}
                                            />
                                            <Input
                                                label="Referência de Acesso (Estrada / Km)"
                                                placeholder="EX.: ESTRADA MUNICIPAL KM 4"
                                                value={referenciaRural}
                                                onChange={(e) => setReferenciaRural(formatUpperInput(e.target.value))}
                                                onBlur={() => setReferenciaRural((v) => normalizeUpperText(v))}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Input
                                                label="Rua / Avenida"
                                                placeholder="EX.: AVENIDA BRASIL"
                                                value={logradouro}
                                                onChange={(e) => setLogradouro(formatUpperInput(e.target.value))}
                                                onBlur={() => setLogradouro((v) => normalizeUpperText(v))}
                                            />
                                            <Input
                                                label="Número"
                                                placeholder="120 ou S/N"
                                                value={numeroEndereco}
                                                onChange={(e) => setNumeroEndereco(formatUpperInput(e.target.value))}
                                                onBlur={() => setNumeroEndereco((v) => normalizeUpperText(v))}
                                            />
                                            <Input
                                                label="Bairro"
                                                placeholder="EX.: CENTRO"
                                                value={bairroComunidade}
                                                onChange={(e) => setBairroComunidade(formatUpperInput(e.target.value))}
                                                onBlur={() => setBairroComunidade((v) => normalizeUpperText(v))}
                                            />
                                            <Input
                                                label="Complemento (Opcional)"
                                                placeholder="EX.: SALA 2"
                                                value={complemento}
                                                onChange={(e) => setComplemento(formatUpperInput(e.target.value))}
                                                onBlur={() => setComplemento((v) => normalizeUpperText(v))}
                                            />
                                        </>
                                    )}

                                    <Input
                                        label={isRural ? 'CEP (Opcional na Zona Rural)' : 'CEP'}
                                        placeholder="00000-000"
                                        maxLength={9}
                                        value={cep}
                                        onChange={(e) => setCep(maskCep(e.target.value))}
                                    />
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-2">
                                            <Input
                                                label="Cidade"
                                                placeholder="EX.: MUNHOZ"
                                                value={cidade}
                                                onChange={(e) => setCidade(formatUpperInput(e.target.value))}
                                                onBlur={() => setCidade((v) => normalizeUpperText(v))}
                                            />
                                        </div>
                                        <Input
                                            label="UF"
                                            placeholder="MG"
                                            maxLength={2}
                                            value={uf}
                                            onChange={(e) => setUf(formatUfInput(e.target.value))}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'aparencia' && (
                        <div className="flex flex-col gap-6 animate-fade-in">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Aparência & Tamanho de Fonte</h2>
                                <p className="text-xs text-gray-500 dark:text-[var(--color-muted)] mt-0.5">
                                    Ajuste a densidade e o tamanho dos textos em todo o Desktop em tempo real.
                                </p>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-2">
                                    Tamanho da Fonte / Densidade
                                </label>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {FONT_SCALE_OPTIONS.map((opt) => {
                                        const selected = fontScale === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => {
                                                    setFontScale(opt.value);
                                                    toast.success(`Escala alterada para: ${opt.label}`);
                                                }}
                                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                    selected
                                                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-sm'
                                                        : 'bg-white/5 border-[var(--color-border)] text-gray-300 hover:border-white/20'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between mb-1">
                                                    <span className="font-black text-emerald-400 text-base">{opt.sample}</span>
                                                    {selected && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                                                </div>
                                                <p className="text-sm font-bold text-gray-900 dark:text-white">{opt.label}</p>
                                                <p className="text-[11px] text-gray-500 dark:text-[var(--color-muted)] mt-0.5">{opt.desc}</p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="max-w-xs">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1.5">
                                    Tema da Interface
                                </label>
                                <SearchableSelect
                                    value={theme}
                                    onChange={(val) => setTheme(val as 'light' | 'dark' | 'system')}
                                    options={[
                                        { label: 'Claro', value: 'light' },
                                        { label: 'Escuro', value: 'dark' },
                                        { label: 'Sistema (Automático)', value: 'system' },
                                    ]}
                                    allowCustom={false}
                                    placeholder="Tema"
                                />
                            </div>
                        </div>
                    )}

                    {activeTab === 'seguranca' && (
                        <div className="flex flex-col gap-6 animate-fade-in">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Segurança da Conta</h2>

                            <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-4 max-w-md">
                                <Input
                                    label="Nova Senha"
                                    type="password"
                                    placeholder="Mínimo 6 caracteres"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    leftIcon={<Key className="w-4 h-4" />}
                                />
                                <Input
                                    label="Confirmar Nova Senha"
                                    type="password"
                                    placeholder="Repita a nova senha"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    leftIcon={<Shield className="w-4 h-4" />}
                                />
                                <div>
                                    <Button type="submit" size="sm" disabled={savingPassword}>
                                        {savingPassword ? 'Atualizando...' : 'Atualizar Senha'}
                                    </Button>
                                </div>
                            </form>

                            <div className="border-t border-[var(--color-border)] pt-5">
                                <h3 className="text-sm font-bold text-red-400 mb-1">Sessões Ativas</h3>
                                <p className="text-xs text-gray-600 dark:text-[var(--color-muted)] mb-3">
                                    Encerre sessões abertas em outros computadores ou celulares mantendo apenas este Desktop conectado.
                                </p>
                                <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={handleCloseOtherSessions}
                                    disabled={closingSessions}
                                >
                                    {closingSessions ? 'Encerrando...' : 'Encerrar todas as outras sessões'}
                                </Button>
                            </div>

                            <div className="border-t border-[var(--color-border)] pt-5 max-w-md space-y-3">
                                <h3 className="text-sm font-bold text-red-500">
                                    Excluir Minha Conta e Dados (Art. 18 LGPD)
                                </h3>
                                <p className="text-xs text-gray-600 dark:text-[var(--color-muted)]">
                                    Ação permanente e irreversível: remove sua conta de autenticação, mídias privadas no Storage e registros vinculados. Digite <strong>EXCLUIR</strong> para habilitar:
                                </p>
                                <Input
                                    label="Confirmação"
                                    placeholder="Digite EXCLUIR"
                                    value={deleteConfirmWord}
                                    onChange={(e) => setDeleteConfirmWord(formatUpperInput(e.target.value))}
                                />
                                <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={deletingAccount || deleteConfirmWord.trim() !== 'EXCLUIR'}
                                    onClick={async () => {
                                        setDeletingAccount(true);
                                        try {
                                            const { error } = await supabase.rpc('delete_own_account', {
                                                p_confirmation: 'EXCLUIR',
                                            });
                                            if (error) throw error;
                                            localStorage.removeItem(DESKTOP_PREFS_KEY);
                                            toast.success('Conta e dados excluídos permanentemente.');
                                            await signOut();
                                        } catch (err: unknown) {
                                            toast.error(translateFriendlyError(err));
                                        } finally {
                                            setDeletingAccount(false);
                                        }
                                    }}
                                >
                                    {deletingAccount ? 'Excluindo conta...' : 'Excluir Minha Conta Permanentemente'}
                                </Button>
                            </div>
                        </div>
                    )}

                    {activeTab === 'sistema' && (
                        <div className="flex flex-col gap-6 animate-fade-in">
                            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Preferências & Diagnóstico</h2>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                        Idioma
                                    </label>
                                    <SearchableSelect
                                        value={prefs.language}
                                        onChange={(val) => savePrefs({ ...prefs, language: val })}
                                        options={[
                                            { label: 'Português (Brasil)', value: 'pt-BR' },
                                            { label: 'English', value: 'en-US' },
                                        ]}
                                        allowCustom={false}
                                        placeholder="Idioma"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                        Unidade Padrão
                                    </label>
                                    <SearchableSelect
                                        value={prefs.defaultUnit}
                                        onChange={(val) => savePrefs({ ...prefs, defaultUnit: val })}
                                        options={[
                                            { label: 'Quilogramas (kg)', value: 'kg' },
                                            { label: 'Sacas (sc)', value: 'sc' },
                                            { label: 'Toneladas (t)', value: 't' },
                                            { label: 'Litros (L)', value: 'L' },
                                        ]}
                                        allowCustom={false}
                                        placeholder="Unidade"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                        Safra Ativa
                                    </label>
                                    <SearchableSelect
                                        value={prefs.activeSeason}
                                        onChange={(val) => savePrefs({ ...prefs, activeSeason: val })}
                                        options={[
                                            { label: '2024/25', value: '2024/25' },
                                            { label: '2025/26', value: '2025/26' },
                                            { label: '2026/27', value: '2026/27' },
                                        ]}
                                        allowCustom={false}
                                        placeholder="Safra"
                                    />
                                </div>
                            </div>

                            <div className="border-t border-[var(--color-border)] pt-4 flex items-center justify-between">
                                <span className="text-sm text-gray-900 dark:text-white font-medium flex items-center gap-2">
                                    <Bell className="w-4 h-4 text-emerald-400" />
                                    Receber notificações importantes do sistema
                                </span>
                                <Switch
                                    checked={prefs.notificationsEnabled}
                                    onCheckedChange={(checked) => savePrefs({ ...prefs, notificationsEnabled: checked })}
                                />
                            </div>

                            <div className="border-t border-[var(--color-border)] pt-5 flex flex-col gap-3">
                                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Conexão & Suporte Técnico</h3>
                                <div className="flex flex-wrap items-center gap-3">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleTestConnection}
                                        disabled={pingStatus === 'checking'}
                                        leftIcon={<Wifi className="w-4 h-4" />}
                                    >
                                        {pingStatus === 'checking'
                                            ? 'Testando...'
                                            : pingStatus === 'online'
                                                ? `Supabase Online (${pingMs}ms)`
                                                : pingStatus === 'offline'
                                                    ? 'Sem Conexão (Tentar de novo)'
                                                    : 'Testar Conexão Supabase'}
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleExportDiagnosticsPdf}
                                        leftIcon={<FileDown className="w-4 h-4" />}
                                    >
                                        Exportar Diagnóstico (PDF)
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={handleClearCache}
                                        leftIcon={<Trash2 className="w-4 h-4" />}
                                    >
                                        Limpar Cache Local
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => window.location.reload()}
                                        leftIcon={<RefreshCw className="w-4 h-4" />}
                                    >
                                        Recarregar App
                                    </Button>
                                </div>
                                {pingStatus === 'offline' && (
                                    <p className="text-xs text-red-400 flex items-center gap-1.5">
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        Não foi possível alcançar o Supabase. Verifique sua conexão de internet.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}
