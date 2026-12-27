import React from 'react';
import {
    CheckCircle2,
    Contrast,
    Moon,
    Palette,
    SquarePen,
    Sun,
    Sunrise,
    Type,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
    useTheme,
    type AccentColor,
    type FontScale,
    type Theme,
} from '../../contexts/ThemeProvider';

interface ThemeAppearancePanelProps {
    embedded?: boolean;
}

const THEME_CARDS: Array<{
    id: Theme;
    title: string;
    subtitle: string;
    modeLabel: string;
    icon: React.ElementType;
    previewBg: string;
    previewText: string;
    previewBorder: string;
    swatches: [string, string, string];
}> = [
    {
        id: 'dark',
        title: 'Escuro Campo',
        subtitle: 'Conforto noturno e galpão',
        modeLabel: 'Escuro',
        icon: Moon,
        previewBg: '#0B1826',
        previewText: '#F8FAFC',
        previewBorder: '#253549',
        swatches: ['#15803D', '#22C55E', '#F8FAFC'],
    },
    {
        id: 'light',
        title: 'Claro Sálvia',
        subtitle: 'Suave sem clarão branco',
        modeLabel: 'Claro',
        icon: Sun,
        previewBg: '#E9EFEC',
        previewText: '#0F172A',
        previewBorder: '#CBD5E1',
        swatches: ['#166534', '#FFFFFF', '#475569'],
    },
    {
        id: 'high-contrast',
        title: 'Alto Contraste',
        subtitle: 'Ideal para sol direto',
        modeLabel: 'Alto Contraste',
        icon: Contrast,
        previewBg: '#000000',
        previewText: '#FFFFFF',
        previewBorder: '#64748B',
        swatches: ['#4ADE80', '#F59E0B', '#FFFFFF'],
    },
    {
        id: 'system',
        title: 'Automático',
        subtitle: 'Segue o sistema operacional',
        modeLabel: 'Automático',
        icon: Sunrise,
        previewBg: 'linear-gradient(135deg, #E9EFEC 50%, #0B1826 50%)',
        previewText: '#22C55E',
        previewBorder: '#475569',
        swatches: ['#166534', '#22C55E', '#F59E0B'],
    },
];

const ACCENT_OPTIONS: Array<{ value: AccentColor; label: string; color: string }> = [
    { value: 'green', label: 'Verde AgroGB', color: '#166534' },
    { value: 'emerald', label: 'Esmeralda Vivo', color: '#059669' },
    { value: 'amber', label: 'Dourado Safra', color: '#D97706' },
    { value: 'sky', label: 'Azul Clima', color: '#0284C7' },
];

const FONT_SCALE_OPTIONS: Array<{ value: FontScale; label: string; desc: string }> = [
    { value: 'compact', label: 'Compacto', desc: '13px • Mais dados na tela' },
    { value: 'normal', label: 'Padrão (Slim)', desc: '14px • Equilibrado' },
    { value: 'comfortable', label: 'Confortável', desc: '15.5px • Leitura suave' },
    { value: 'large', label: 'Grande', desc: '17px • Alta legibilidade' },
];

export function ThemeAppearancePanel({ embedded = false }: ThemeAppearancePanelProps) {
    const {
        theme,
        resolvedTheme,
        setTheme,
        accentColor,
        setAccentColor,
        highContrastInputs,
        setHighContrastInputs,
        fontScale,
        setFontScale,
    } = useTheme();

    const activeThemeCard = THEME_CARDS.find((t) => t.id === theme) || THEME_CARDS[0];
    const activeAccent = ACCENT_OPTIONS.find((a) => a.value === accentColor) || ACCENT_OPTIONS[0];
    const activeScale = FONT_SCALE_OPTIONS.find((f) => f.value === fontScale) || FONT_SCALE_OPTIONS[1];

    const handleSave = () => {
        setTheme(theme);
        setAccentColor(accentColor);
        setHighContrastInputs(highContrastInputs);
        setFontScale(fontScale);
        toast.success('Preferências de aparência salvas neste computador!');
    };

    const previewPalette =
        resolvedTheme === 'light'
            ? {
                  frameBg: '#E9EFEC',
                  sideBg: '#F1F5F2',
                  cardBg: '#FFFFFF',
                  text: '#0F172A',
                  muted: '#475569',
                  border: '#CBD5E1',
                  inputBorder: highContrastInputs ? '#64748B' : '#CBD5E1',
              }
            : resolvedTheme === 'high-contrast'
                ? {
                      frameBg: '#000000',
                      sideBg: '#05090E',
                      cardBg: '#0D1520',
                      text: '#FFFFFF',
                      muted: '#E2E8F0',
                      border: '#64748B',
                      inputBorder: '#94A3B8',
                  }
                : {
                      frameBg: '#0B1826',
                      sideBg: '#070E17',
                      cardBg: '#162336',
                      text: '#F8FAFC',
                      muted: '#94A3B8',
                      border: '#253549',
                      inputBorder: highContrastInputs ? '#475569' : '#253549',
                  };

    return (
        <div className="flex flex-col gap-6 animate-fade-in">
            {!embedded && (
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl lg:text-3xl font-black text-[var(--on-surface)] tracking-tight">
                            Personalização &gt; Temas e Contraste
                        </h1>
                        <p className="text-sm text-[var(--on-surface-variant)] mt-1">
                            Escolha o modo claro ou escuro, ajuste a cor de destaque e o conforto visual das caixas de texto.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-sm font-bold transition-all cursor-pointer"
                    >
                        <CheckCircle2 className="w-4 h-4" />
                        Salvar preferências
                    </button>
                </header>
            )}

            {/* Pré-visualização em Tempo Real */}
            <section className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--on-surface)]">
                            Pré-visualização do painel
                        </span>
                        <span className="text-xs font-bold text-[var(--accent)]">
                            {activeThemeCard.title}
                        </span>
                    </div>

                    <div
                        className="rounded-xl p-4 flex gap-3.5 shadow-sm transition-colors duration-200"
                        style={{
                            background: previewPalette.frameBg,
                            border: `1px solid ${previewPalette.border}`,
                        }}
                    >
                        <div
                            className="w-24 sm:w-28 rounded-lg p-2.5 flex flex-col gap-2 shrink-0"
                            style={{
                                background: previewPalette.sideBg,
                                border: `1px solid ${previewPalette.border}`,
                            }}
                        >
                            <div
                                className="h-2.5 w-14 rounded-full"
                                style={{ background: activeAccent.color }}
                            />
                            <div
                                className="h-2 w-16 rounded-full opacity-40"
                                style={{ background: previewPalette.muted }}
                            />
                            <div
                                className="h-2 w-12 rounded-full opacity-40"
                                style={{ background: previewPalette.muted }}
                            />
                            <div
                                className="h-2 w-14 rounded-full opacity-40"
                                style={{ background: previewPalette.muted }}
                            />
                        </div>

                        <div className="flex-1 flex flex-col gap-3 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                                <span
                                    className="text-base font-extrabold truncate"
                                    style={{ color: previewPalette.text }}
                                >
                                    Aa • Produção
                                </span>
                                <span
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white shrink-0"
                                    style={{ background: activeAccent.color }}
                                >
                                    Novo registro
                                </span>
                            </div>

                            <div
                                className="rounded-lg p-3 flex flex-col gap-1.5"
                                style={{
                                    background: previewPalette.cardBg,
                                    border: `1px solid ${previewPalette.border}`,
                                }}
                            >
                                <span
                                    className="text-[11px] font-bold"
                                    style={{ color: previewPalette.muted }}
                                >
                                    Caixa de texto destacada
                                </span>
                                <div
                                    className="h-8 rounded-md px-2.5 flex items-center"
                                    style={{
                                        background: previewPalette.frameBg,
                                        border: `1px solid ${previewPalette.inputBorder}`,
                                    }}
                                >
                                    <span
                                        className="text-xs font-medium truncate"
                                        style={{ color: previewPalette.text }}
                                    >
                                        Talhão 02 — Morango Albion
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-3">
                    <h2 className="text-sm font-bold text-[var(--on-surface)]">
                        Resumo do tema ativo
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3 flex flex-col gap-0.5">
                            <span className="text-[11px] font-semibold text-[var(--on-surface-variant)]">
                                Modo
                            </span>
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                {activeThemeCard.modeLabel}
                            </span>
                        </div>
                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3 flex flex-col gap-0.5">
                            <span className="text-[11px] font-semibold text-[var(--on-surface-variant)]">
                                Destaque
                            </span>
                            <span className="text-sm font-bold text-[var(--accent)]">
                                {activeAccent.label}
                            </span>
                        </div>
                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3 flex flex-col gap-0.5">
                            <span className="text-[11px] font-semibold text-[var(--on-surface-variant)]">
                                Caixas de texto
                            </span>
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                {highContrastInputs ? 'Recuo nítido' : 'Suave'}
                            </span>
                        </div>
                        <div className="rounded-xl bg-[var(--surface)] border border-[var(--outline)] p-3 flex flex-col gap-0.5">
                            <span className="text-[11px] font-semibold text-[var(--on-surface-variant)]">
                                Densidade
                            </span>
                            <span className="text-sm font-bold text-[var(--on-surface)]">
                                {activeScale.label}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* Grade de 4 Temas */}
            <section className="flex flex-col gap-3">
                <h2 className="text-base font-extrabold text-[var(--on-surface)]">
                    Escolha um tema
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {THEME_CARDS.map((card) => {
                        const selected = theme === card.id;
                        const Icon = card.icon;
                        return (
                            <button
                                key={card.id}
                                type="button"
                                onClick={() => setTheme(card.id)}
                                className={`text-left rounded-2xl bg-[var(--surface-container)] p-4 flex flex-col gap-3 transition-all cursor-pointer ${
                                    selected
                                        ? 'border-2 border-[var(--accent)] shadow-sm'
                                        : 'border border-[var(--outline)] hover:border-[var(--accent)]/60'
                                }`}
                            >
                                <div
                                    className="rounded-xl p-4 flex items-center justify-between"
                                    style={{
                                        background: card.previewBg,
                                        border: `1px solid ${card.previewBorder}`,
                                    }}
                                >
                                    <span
                                        className="text-2xl font-black"
                                        style={{ color: card.previewText }}
                                    >
                                        Aa
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        {card.swatches.map((hex, idx) => (
                                            <span
                                                key={`${card.id}-${idx}`}
                                                className="w-3 h-3 rounded-full border border-black/20"
                                                style={{ backgroundColor: hex }}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-sm font-bold text-[var(--on-surface)] flex items-center gap-1.5">
                                            <Icon className="w-4 h-4 text-[var(--accent)]" />
                                            {card.title}
                                        </p>
                                        <p className="text-xs text-[var(--on-surface-variant)] mt-0.5">
                                            {card.subtitle}
                                        </p>
                                    </div>
                                    {selected && (
                                        <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Ajustes Avançados */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                            <Palette className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[var(--on-surface)]">
                                Cor de destaque
                            </h3>
                            <p className="text-xs text-[var(--on-surface-variant)] truncate">
                                Verde AgroGB, Esmeralda, Dourado ou Azul
                            </p>
                        </div>
                    </div>
                    <select
                        aria-label="Cor de destaque"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value as AccentColor)}
                        className="min-h-[40px] rounded-xl bg-[var(--surface)] border border-[var(--outline)] px-3 text-xs font-bold text-[var(--on-surface)] focus:border-[var(--accent)] focus:outline-none cursor-pointer"
                    >
                        {ACCENT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                </div>

                <label className="bg-[var(--surface-container)] border border-[var(--outline)] rounded-2xl p-4 flex items-center justify-between gap-4 cursor-pointer select-none">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                            <SquarePen className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[var(--on-surface)]">
                                Caixas de texto destacadas
                            </h3>
                            <p className="text-xs text-[var(--on-surface-variant)] truncate">
                                Separação nítida entre campos e cartões
                            </p>
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={highContrastInputs}
                        onChange={(e) => setHighContrastInputs(e.target.checked)}
                        className="w-5 h-5 rounded border-[var(--outline)] accent-[var(--primary)] cursor-pointer shrink-0"
                    />
                </label>
            </section>

            {/* Tamanho da Fonte / Densidade */}
            <section className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                    <Type className="w-4 h-4 text-[var(--accent)]" />
                    <h2 className="text-base font-extrabold text-[var(--on-surface)]">
                        Tamanho da Fonte / Densidade
                    </h2>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {FONT_SCALE_OPTIONS.map((opt) => {
                        const selected = fontScale === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setFontScale(opt.value)}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                                    selected
                                        ? 'bg-[var(--primary)]/10 border-2 border-[var(--accent)]'
                                        : 'bg-[var(--surface-container)] border-[var(--outline)] hover:border-[var(--accent)]/60'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-1">
                                    <span className="font-black text-[var(--accent)] text-base">
                                        Aa
                                    </span>
                                    {selected && (
                                        <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
                                    )}
                                </div>
                                <p className="text-sm font-bold text-[var(--on-surface)]">
                                    {opt.label}
                                </p>
                                <p className="text-[11px] text-[var(--on-surface-variant)] mt-0.5">
                                    {opt.desc}
                                </p>
                            </button>
                        );
                    })}
                </div>
            </section>

            {embedded && (
                <div className="flex justify-end pt-2 border-t border-[var(--outline)]">
                    <button
                        type="button"
                        onClick={handleSave}
                        className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-sm font-bold transition-all cursor-pointer"
                    >
                        <CheckCircle2 className="w-4 h-4" />
                        Salvar preferências
                    </button>
                </div>
            )}
        </div>
    );
}
