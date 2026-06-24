import type { TFunction } from 'i18next';
import { PERMISSION_MODE_CATALOG, type PermissionMode } from '../../shared/types';

const PERMISSION_LABEL_KEYS: Record<PermissionMode, string> = {
  auto: 'settings.claude.permissionAuto',
  acceptEdits: 'settings.claude.permissionAcceptEdits',
  bypassPermissions: 'settings.claude.permissionSkipAll',
  dontAsk: 'settings.claude.permissionDontAsk',
  default: 'settings.claude.permissionDefault',
};

const PERMISSION_DESCRIPTION_KEYS: Record<PermissionMode, string> = {
  auto: 'settings.claude.permissionAutoDescription',
  acceptEdits: 'settings.claude.permissionAcceptEditsDescription',
  bypassPermissions: 'settings.claude.permissionSkipAllDescription',
  dontAsk: 'settings.claude.permissionDontAskDescription',
  default: 'settings.claude.permissionDefaultDescription',
};

export function permissionModeLabel(t: TFunction, value: PermissionMode): string {
  return t(PERMISSION_LABEL_KEYS[value]);
}

export function permissionModeDescription(t: TFunction, value: PermissionMode): string {
  return t(PERMISSION_DESCRIPTION_KEYS[value]);
}

export function toPermissionModeOptions(t: TFunction) {
  return PERMISSION_MODE_CATALOG.map((o) => ({
    value: o.value,
    label: permissionModeLabel(t, o.value),
    description: permissionModeDescription(t, o.value),
  }));
}
