import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useSettingsEditor } from '../hooks/useSettingsEditor';
import { AccountSection } from './settings/AccountSection';
import { AppearanceSection } from './settings/AppearanceSection';
import { GitSection } from './settings/GitSection';
import { ProvidersSection } from './settings/ProvidersSection';
import { ShortcutsSection } from './settings/ShortcutsSection';
import { AboutSection } from './settings/AboutSection';

type SectionId = 'account' | 'providers' | 'appearance' | 'git' | 'shortcuts' | 'about';

interface SectionDef {
  id: SectionId;
  tKey: string;
  icon: string;
}

const SECTIONS: SectionDef[] = [
  { id: 'account', tKey: 'settings.account.title', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { id: 'providers', tKey: 'settings.providers.title', icon: 'M5 12h14M12 5l7 7-7 7' },
  { id: 'appearance', tKey: 'settings.appearance.title', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
  { id: 'git', tKey: 'settings.git.title', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1' },
  { id: 'shortcuts', tKey: 'settings.shortcuts.title', icon: 'M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4' },
  { id: 'about', tKey: 'settings.about.title', icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
];

export function SettingsPage({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const advancedSettingsSection = useKanbanStore((s) => s.advancedSettingsSection);
  const [activeSection, setActiveSection] = useState<SectionId>(
    (advancedSettingsSection as SectionId) || 'appearance',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const {
    local,
    patchSettings,
    resetDefaults,
    recordingId,
    setRecordingId,
    toggleHints,
    toggleShortcut,
    availableModels,
    installedEditors,
    defaultModelOption,
    thinkingModeOptions,
    effortOptions,
    normalizedDefaultEffort,
  } = useSettingsEditor();

  // Escape to close (or cancel recording, or clear search)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recordingId) {
          setRecordingId(null);
        } else if (searchQuery) {
          setSearchQuery('');
          searchRef.current?.blur();
        } else {
          onClose();
        }
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [recordingId, searchQuery, onClose, setRecordingId]);

  const isSearching = searchQuery.length > 0;
  const filter = isSearching ? searchQuery : undefined;

  const renderAllSections = () => (
    <div className="space-y-8">
      <AccountSection filter={filter} />
      <ProvidersSection
        local={local}
        patchSettings={patchSettings}
        availableModels={availableModels}
        defaultModelOption={defaultModelOption}
        thinkingModeOptions={thinkingModeOptions}
        effortOptions={effortOptions}
        normalizedDefaultEffort={normalizedDefaultEffort}
        filter={filter}
      />
      <AppearanceSection
        local={local}
        patchSettings={patchSettings}
        installedEditors={installedEditors}
        filter={filter}
      />
      <GitSection local={local} patchSettings={patchSettings} filter={filter} />
      <ShortcutsSection
        local={local}
        patchSettings={patchSettings}
        recordingId={recordingId}
        setRecordingId={setRecordingId}
        toggleShortcut={toggleShortcut}
        toggleHints={toggleHints}
        filter={filter}
      />
      <AboutSection onResetDefaults={resetDefaults} onSettingsImported={(s) => patchSettings(() => s)} filter={filter} />
    </div>
  );

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'account':
        return <AccountSection />;
      case 'providers':
        return (
          <ProvidersSection
            local={local}
            patchSettings={patchSettings}
            availableModels={availableModels}
            defaultModelOption={defaultModelOption}
            thinkingModeOptions={thinkingModeOptions}
            effortOptions={effortOptions}
            normalizedDefaultEffort={normalizedDefaultEffort}
          />
        );
      case 'appearance':
        return (
          <AppearanceSection local={local} patchSettings={patchSettings} installedEditors={installedEditors} />
        );
      case 'git':
        return <GitSection local={local} patchSettings={patchSettings} />;
      case 'shortcuts':
        return (
          <ShortcutsSection
            local={local}
            patchSettings={patchSettings}
            recordingId={recordingId}
            setRecordingId={setRecordingId}
            toggleShortcut={toggleShortcut}
            toggleHints={toggleHints}
          />
        );
      case 'about':
        return <AboutSection onResetDefaults={resetDefaults} onSettingsImported={(s) => patchSettings(() => s)} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-1 min-h-0">
      {/* Left sidebar nav */}
      <nav className="w-52 border-r border-chrome/40 bg-surface-secondary/30 flex flex-col shrink-0">
        <div className="p-3 pt-4 space-y-0.5 flex-1">
          {/* Search */}
          <div className="relative mb-3">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-content-tertiary pointer-events-none"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              ref={searchRef}
              type="text"
              placeholder={t('settings.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-[12px] rounded-md border border-chrome/40 bg-surface-elevated text-content-primary placeholder:text-content-tertiary focus:outline-none focus:ring-1 focus:ring-focus-ring/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-content-tertiary hover:text-content-secondary"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => {
                setActiveSection(section.id);
                setSearchQuery('');
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                !isSearching && activeSection === section.id
                  ? 'bg-surface-tertiary/80 text-content-primary'
                  : isSearching
                    ? 'text-content-tertiary'
                    : 'text-content-secondary hover:text-content-primary hover:bg-surface-tertiary/40'
              }`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 opacity-70"
              >
                <path d={section.icon} />
              </svg>
              {t(section.tKey)}
            </button>
          ))}
        </div>

        <div className="p-3 border-t border-chrome/30">
          <button
            type="button"
            onClick={onClose}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[12px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/40 transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
              <path d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {t('settings.backToBoard')}
          </button>
        </div>
      </nav>

      {/* Content area */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-xl mx-auto p-8">
          {isSearching ? renderAllSections() : renderActiveSection()}
        </div>
      </div>
    </div>
  );
}
