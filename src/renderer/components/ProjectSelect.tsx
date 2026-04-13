import { forwardRef, useImperativeHandle, useRef, useCallback } from 'react';
import { getProjectColor } from '../../shared/types';
import { CustomSelect } from './CustomSelect';
import type { Project } from '../types/index';

interface ProjectSelectProps {
  projects: Project[];
  value: string;
  onChange: (projectId: string) => void;
  className?: string;
}

export interface ProjectSelectHandle {
  focus: () => void;
  showPicker?: () => void;
}

export const ProjectSelect = forwardRef<ProjectSelectHandle, ProjectSelectProps>(
  function ProjectSelect({ projects, value, onChange, className }, ref) {
    const selected = projects.find((p) => p.id === value);
    const triggerRef = useRef<{ focus: () => void; click: () => void } | null>(null);

    useImperativeHandle(ref, () => ({
      focus: () => triggerRef.current?.focus(),
      showPicker: () => triggerRef.current?.click(),
    }));

    // Capture the trigger button ref from the CustomSelect container
    const containerRefCb = useCallback((node: HTMLDivElement | null) => {
      if (node) {
        const btn = node.querySelector('button');
        triggerRef.current = btn;
      } else {
        triggerRef.current = null;
      }
    }, []);

    return (
      <div ref={containerRefCb}>
        <CustomSelect
          items={projects.map((p) => ({
            value: p.id,
            label: p.name,
            icon: (
              <span
                className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getProjectColor(p.color) }}
              />
            ),
          }))}
          value={value}
          onChange={onChange}
          triggerIcon={
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: getProjectColor(selected?.color) }}
            />
          }
          className={className}
        />
      </div>
    );
  },
);
