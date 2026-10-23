import { ICON_PATHS } from '../constants/brand';
import type { NavItem } from '../types';

export const NAV_ITEMS: NavItem[] = [
  { id: 'chat', label: 'Chat', icon: ICON_PATHS.chat },
  { id: 'history', label: 'History', icon: ICON_PATHS.history },
  { id: 'guides', label: 'Guides', icon: ICON_PATHS.guides },
  { id: 'settings', label: 'Settings', icon: ICON_PATHS.settings },
];
