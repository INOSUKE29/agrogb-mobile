/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'dark' | 'light' | 'system';
export type FontScale = 'compact' | 'normal' | 'comfortable' | 'large';

const FONT_SCALE_PX: Record<FontScale, string> = {
  compact: '13px',
  normal: '14px',
  comfortable: '15.5px',
  large: '17px',
};

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
  fontScaleStorageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  fontScale: FontScale;
  setFontScale: (scale: FontScale) => void;
};

const initialState: ThemeProviderState = {
  theme: 'system',
  setTheme: () => null,
  fontScale: 'normal',
  setFontScale: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = 'system',
  storageKey = 'agrogb-ui-theme',
  fontScaleStorageKey = 'agrogb-ui-font-scale',
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
  );
  const [fontScale, setFontScaleState] = useState<FontScale>(() => {
    const saved = localStorage.getItem(fontScaleStorageKey) as FontScale | null;
    return saved && saved in FONT_SCALE_PX ? saved : 'normal';
  });

  useEffect(() => {
    const root = window.document.documentElement;

    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
        .matches
        ? 'dark'
        : 'light';

      root.classList.add(systemTheme);
      return;
    }

    root.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.style.fontSize = FONT_SCALE_PX[fontScale] || FONT_SCALE_PX.normal;
    root.dataset.fontScale = fontScale;
  }, [fontScale]);

  const value: ThemeProviderState = {
    theme,
    setTheme: (theme_local: Theme) => {
      localStorage.setItem(storageKey, theme_local);
      setTheme(theme_local);
    },
    fontScale,
    setFontScale: (scale: FontScale) => {
      localStorage.setItem(fontScaleStorageKey, scale);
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
