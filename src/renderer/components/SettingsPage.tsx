import { useState, useEffect, useMemo } from 'react';
import { useKanbanStore } from '../hooks/useKanbanStore';
import { useSettingsEditor } from '../hooks/useSettingsEditor';
import { AccountSection } from './settings/AccountSection';
import { AppearanceSection } from './settings/AppearanceSection';
import { GitSection } from './settings/GitSection';
import { ClaudeSection } from './settings/ClaudeSection';
import { CursorSection } from './settings/CursorSection';
import { CodexSection } from './settings/CodexSection';
import { ProvidersSection } from './settings/ProvidersSection';
import { ShortcutsSection } from './settings/ShortcutsSection';
import { AboutSection } from './settings/AboutSection';
import type { ProviderId } from '../types/index';

type SectionId = 'account' | 'providers' | 'appearance' | 'git' | 'claude' | 'cursor' | 'codex' | 'shortcuts' | 'about';

interface SectionDef {
  id: SectionId;
  label: string;
  icon: string;
  /** If set, this section is only enabled when the provider is installed */
  providerId?: ProviderId;
}

const SECTIONS: SectionDef[] = [
  { id: 'account', label: 'Account', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { id: 'providers', label: 'Providers', icon: 'M5 12h14M12 5l7 7-7 7' },
  { id: 'appearance', label: 'Appearance', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
  { id: 'git', label: 'Git', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1' },
  { id: 'claude', label: 'Claude', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z', providerId: 'claude' },
  { id: 'cursor', label: 'Cursor', icon: 'M13 10V3L4 14h7v7l9-11h-7z', providerId: 'cursor' },
  { id: 'codex', label: 'Codex', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4', providerId: 'codex' },
  { id: 'shortcuts', label: 'Shortcuts', icon: 'M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4' },
  { id: 'about', label: 'About', icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
];

export function SettingsPage({ onClose }: { onClose: () => void }) {
  const advancedSettingsSection = useKanbanStore((s) => s.advancedSettingsSection);
  const providerStatuses = useKanbanStore((s) => s.providerStatuses);
  const [activeSection, setActiveSection] = useState<SectionId>(
    (advancedSettingsSection as SectionId) || 'appearance',
  );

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

  // Determine which provider sections are enabled
  const disabledSections = useMemo(() => {
    const disabled = new Set<SectionId>();
    for (const section of SECTIONS) {
      if (section.providerId) {
        const status = providerStatuses?.[section.providerId];
        if (!status?.installed) {
          disabled.add(section.id);
        }
      }
    }
    return disabled;
  }, [providerStatuses]);

  // Escape to close (or cancel recording)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recordingId) {
          setRecordingId(null);
        } else {
          onClose();
        }
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [recordingId, onClose, setRecordingId]);

  return (
    <div className="flex flex-1 min-h-0">
      {/* Left sidebar nav */}
      <nav className="w-52 border-r border-chrome/40 bg-surface-secondary/30 flex flex-col shrink-0">
        <div className="p-3 pt-4 space-y-0.5 flex-1">
          {SECTIONS.map((section) => {
            const isDisabled = disabledSections.has(section.id);
            return (
              <button
                key={section.id}
                onClick={() => !isDisabled && setActiveSection(section.id)}
                disabled={isDisabled}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  isDisabled
                    ? 'text-content-tertiary/40 cursor-not-allowed'
                    : activeSection === section.id
                      ? 'bg-surface-tertiary/80 text-content-primary'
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
                  className={`shrink-0 ${isDisabled ? 'opacity-30' : 'opacity-70'}`}
                >
                  <path d={section.icon} />
                </svg>
                {section.label}
              </button>
            );
          })}
        </div>

        <div className="p-3 border-t border-chrome/30">
          <button
            onClick={onClose}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[12px] text-content-tertiary hover:text-content-secondary hover:bg-surface-tertiary/40 transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
              <path d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Board
          </button>
        </div>
      </nav>

      {/* Content area */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-xl mx-auto p-8">
          {activeSection === 'account' && <AccountSection />}
          {activeSection === 'providers' && (
            <ProvidersSection local={local} patchSettings={patchSettings} />
          )}
          {activeSection === 'appearance' && (
            <AppearanceSection
              local={local}
              patchSettings={patchSettings}
              installedEditors={installedEditors}
            />
          )}
          {activeSection === 'git' && (
            <GitSection local={local} patchSettings={patchSettings} />
          )}
          {activeSection === 'claude' && (
            <ClaudeSection
              local={local}
              patchSettings={patchSettings}
              availableModels={availableModels}
              defaultModelOption={defaultModelOption}
              thinkingModeOptions={thinkingModeOptions}
              effortOptions={effortOptions}
              normalizedDefaultEffort={normalizedDefaultEffort}
            />
          )}
          {activeSection === 'cursor' && (
            <CursorSection local={local} patchSettings={patchSettings} />
          )}
          {activeSection === 'codex' && (
            <CodexSection local={local} patchSettings={patchSettings} />
          )}
          {activeSection === 'shortcuts' && (
            <ShortcutsSection
              local={local}
              patchSettings={patchSettings}
              recordingId={recordingId}
              setRecordingId={setRecordingId}
              toggleShortcut={toggleShortcut}
              toggleHints={toggleHints}
            />
          )}
          {activeSection === 'about' && (
            <AboutSection onResetDefaults={resetDefaults} />
          )}
        </div>
      </div>
    </div>
  );
}
