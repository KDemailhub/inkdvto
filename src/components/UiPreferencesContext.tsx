import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  ClinicalTheme,
  ExperienceMode,
  TextComfortScale,
  UiPreferences,
  DEFAULT_UI_PREFERENCES,
  loadUiPreferences,
  saveUiPreferences,
} from '../utils/uiPreferences';

interface UiPreferencesContextValue extends UiPreferences {
  isDark: boolean;
  isGuided: boolean;
  isLargeText: boolean;
  setTheme: (theme: ClinicalTheme) => void;
  toggleTheme: () => void;
  setExperienceMode: (mode: ExperienceMode) => void;
  toggleExperienceMode: () => void;
  setTextScale: (scale: TextComfortScale) => void;
  toggleTextScale: () => void;
}

const UiPreferencesContext = createContext<UiPreferencesContextValue>({
  ...DEFAULT_UI_PREFERENCES,
  isDark: false,
  isGuided: true,
  isLargeText: false,
  setTheme: () => {},
  toggleTheme: () => {},
  setExperienceMode: () => {},
  toggleExperienceMode: () => {},
  setTextScale: () => {},
  toggleTextScale: () => {},
});

function applyDocumentPreferences(prefs: UiPreferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', prefs.theme === 'dark');
  root.dataset.theme = prefs.theme;
  root.dataset.experienceMode = prefs.experienceMode;
  root.dataset.textScale = prefs.textScale;
  root.style.colorScheme = prefs.theme;
}

export const UiPreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<UiPreferences>(() => {
    const initial = loadUiPreferences();
    applyDocumentPreferences(initial);
    return initial;
  });

  useEffect(() => {
    applyDocumentPreferences(prefs);
    saveUiPreferences(prefs);
  }, [prefs]);

  const setTheme = useCallback((theme: ClinicalTheme) => {
    setPrefs((prev) => (prev.theme === theme ? prev : { ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPrefs((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const setExperienceMode = useCallback((experienceMode: ExperienceMode) => {
    setPrefs((prev) => (prev.experienceMode === experienceMode ? prev : { ...prev, experienceMode }));
  }, []);

  const toggleExperienceMode = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      experienceMode: prev.experienceMode === 'guided' ? 'pro' : 'guided',
    }));
  }, []);

  const setTextScale = useCallback((textScale: TextComfortScale) => {
    setPrefs((prev) => (prev.textScale === textScale ? prev : { ...prev, textScale }));
  }, []);

  const toggleTextScale = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      textScale: prev.textScale === 'large' ? 'comfort' : 'large',
    }));
  }, []);

  const value = useMemo<UiPreferencesContextValue>(
    () => ({
      ...prefs,
      isDark: prefs.theme === 'dark',
      isGuided: prefs.experienceMode === 'guided',
      isLargeText: prefs.textScale === 'large',
      setTheme,
      toggleTheme,
      setExperienceMode,
      toggleExperienceMode,
      setTextScale,
      toggleTextScale,
    }),
    [prefs, setTheme, toggleTheme, setExperienceMode, toggleExperienceMode, setTextScale, toggleTextScale]
  );

  return <UiPreferencesContext.Provider value={value}>{children}</UiPreferencesContext.Provider>;
};

export function useUiPreferences(): UiPreferencesContextValue {
  return useContext(UiPreferencesContext);
}
