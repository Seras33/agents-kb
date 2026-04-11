import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from './useKanbanStore';
import { resolveLanguage } from '../i18n';

export function useLanguageSync() {
  const { i18n } = useTranslation();
  const language = useKanbanStore((s) => s.settings.language);

  useEffect(() => {
    window.electronAPI.appGetLocale().then((osLocale) => {
      const resolved = resolveLanguage(language ?? 'system', osLocale);
      if (i18n.language !== resolved) {
        i18n.changeLanguage(resolved);
      }
    });
  }, [language, i18n]);
}
