/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light' | 'high-contrast' | 'system';
export type ResolvedTheme = 'dark' | 'light' | 'high-contrast';
export type AccentColor = 'green' | 'emerald' | 'amber' | 'sky';
export type FontScale = 'compact' | 'normal' | 'comfortable' | 'large';

const FONT_SCALE_PX: Record<FontScale, string> = {
  compact: '13px',
  normal: '14px',
  comfortable: '15.5px',
  large: '17px',
};

const VALID_THEMES = new Set<Theme>(['dark', 'light', 'high-contrast', 'system']);
const VALID_ACCENTS = new Set<AccentColor>(['green', 'emerald', 'amber', 'sky']);

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
  accentStorageKey?: string;
  inputContrastStorageKey?: string;
  fontScaleStorageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  accentColor: AccentColor;
  setAccentColor: (accent: AccentColor) => void;
  highContrastInputs: boolean;
  setHighContrastInputs: (enabled: boolean) => void;
  fontScale: FontScale;
  setFontScale: (scale: FontScale) => void;
};

const initialState: ThemeProviderState = {
  theme: 'dark',
  resolvedTheme: 'dark',
  setTheme: () => null,
  accentColor: 'green',
  setAccentColor: () => null,
  highContrastInputs: true,
  setHighContrastInputs: () => null,
  fontScale: 'normal',
  setFontScale: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

function resolveThemeValue(theme: Theme): ResolvedTheme {
  if (theme === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }
  return theme;
}

export function ThemeProvider({
  children,
  defaultTheme = 'dark',
  storageKey = 'agrogb-ui-theme',
  accentStorageKey = 'agrogb-ui-accent',
  inputContrastStorageKey = 'agrogb-ui-input-contrast',
  fontScaleStorageKey = 'agrogb-ui-font-scale',
  ...props
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(storageKey) as Theme | null;
      return saved && VALID_THEMES.has(saved) ? saved : defaultTheme;
    } catch {
      return defaultTheme;
    }
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveThemeValue(theme)
  );

  const [accentColor, setAccentColorState] = useState<AccentColor>(() => {
    try {
      const saved = localStorage.getItem(accentStorageKey) as AccentColor | null;
      return saved && VALID_ACCENTS.has(saved) ? saved : 'green';
    } catch {
      return 'green';
    }
  });

  const [highContrastInputs, setHighContrastInputsState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(inputContrastStorageKey);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [fontScale, setFontScaleState] = useState<FontScale>(() => {
    try {
      const saved = localStorage.getItem(fontScaleStorageKey) as FontScale | null;
      return saved && saved in FONT_SCALE_PX ? saved : 'normal';
    } catch {
      return 'normal';
    }
  });

  useEffect(() => {
    const root = window.document.documentElement;

    const applyTheme = (nextTheme: Theme) => {
      const nextResolved = resolveThemeValue(nextTheme);
      setResolvedTheme(nextResolved);

      root.classList.remove('light', 'dark', 'high-contrast');
      if (nextResolved === 'high-contrast') {
        root.classList.add('dark', 'high-contrast');
      } else {
        root.classList.add(nextResolved);
      }
      root.dataset.theme = nextResolved;
    };

    applyTheme(theme);

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme('system');
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
  }, [theme]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.dataset.accent = accentColor;
  }, [accentColor]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.dataset.inputContrast = highContrastInputs ? 'high' : 'normal';
  }, [highContrastInputs]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.style.fontSize = FONT_SCALE_PX[fontScale] || FONT_SCALE_PX.normal;
    root.dataset.fontScale = fontScale;
  }, [fontScale]);

  const value: ThemeProviderState = {
    theme,
    resolvedTheme,
    setTheme: (nextTheme: Theme) => {
      try {
        localStorage.setItem(storageKey, nextTheme);
      } catch {
        // Ignora erro de acesso ao localStorage
      }
      setThemeState(nextTheme);
    },
    accentColor,
    setAccentColor: (nextAccent: AccentColor) => {
      try {
        localStorage.setItem(accentStorageKey, nextAccent);
      } catch {
        // Ignora erro de acesso ao localStorage
      }
      setAccentColorState(nextAccent);
    },
    highContrastInputs,
    setHighContrastInputs: (enabled: boolean) => {
      try {
        localStorage.setItem(inputContrastStorageKey, String(enabled));
      } catch {
        // Ignora erro de acesso ao localStorage
      }
      setHighContrastInputsState(enabled);
    },
    fontScale,
    setFontScale: (scale: FontScale) => {
      try {
        localStorage.setItem(fontScaleStorageKey, scale);
      } catch {
        // Ignora erro de acesso ao localStorage
      }
      setFontScaleState(scale);
    },
  };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error('useTheme must be used within a ThemeProvider');

  return context;
};
