import { useEffect, useState, type ComponentType } from 'react';
import { Info, Mic, MousePointer2, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Segmented, ShortcutKeys, Toggle } from '../../../../components/ui';
import { Icon } from '../../../../components/icons';
import { ICON_PATHS } from '../../../../constants/brand';
import { SettingsGroup, SettingsRow, SettingsSelect, SettingsButton } from './SettingsRow';
import { THEME_OPTIONS, useAppTheme } from '../../../../hooks/useAppTheme';
import { useSettings } from '../../../../hooks/useSettings';
import { useHistory } from '../../../../hooks/useHistory';
import { useVoices } from '../../../../hooks/useVoices';
import { naturalVoices } from '../../../../constants/voices';
import { useUpdates } from '../../../../hooks/useUpdates';
import { shortTime } from '../../../../lib/format';
import { CURSOR_POSITIONS, LANGUAGES, TALK_KEY_LABELS } from '../../../../constants/settings';
import type { Settings, TalkKey, UpdateStatus } from '../../../../types';
import './settings.css';

// Segmented controls show labels; the store keeps lower-case values.
const MODES = { Hold: 'hold', 'Tap to start': 'tap' } as const;
const SPEEDS = { Slower: 'slower', Normal: 'normal', Faster: 'faster' } as const;
const SIZES = { Small: 'small', Medium: 'medium', Large: 'large' } as const;

function labelOf<T extends Record<string, string>>(map: T, value: string) {
  return (Object.keys(map) as (keyof T & string)[]).find((k) => map[k] === value) ?? (Object.keys(map)[0] as keyof T & string);
}

function updateText(u: UpdateStatus) {
  switch (u.state) {
    case 'checking':
      return 'Checking…';
    case 'downloading':
      return `Downloading ${u.version ?? 'update'}${u.percent ? ` (${u.percent}%)` : ''}`;
    case 'ready':
      return `Version ${u.version} is ready`;
    case 'error':
      return 'Couldn’t check for updates';
    case 'none':
      return u.checkedAt ? `Up to date · checked ${shortTime(u.checkedAt)}` : 'Up to date';
    default:
      return undefined;
  }
}

/** The groups on this page, in order. The island's Settings sidebar shows one at a time. */
export const SETTINGS_SECTIONS = [
  { id: 'talk', label: 'Talking to Cue' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'behaviour', label: 'Behaviour' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'about', label: 'About' },
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['id'];

/** One icon per section: group titles here, and the island's Settings sidebar. */
export const SETTINGS_ICONS: Record<SettingsSection, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  talk: Mic,
  cursor: MousePointer2,
  behaviour: SlidersHorizontal,
  privacy: ShieldCheck,
  about: Info,
};

function groupIcon(id: SettingsSection) {
  const SectionIcon = SETTINGS_ICONS[id];
  return <SectionIcon size={13} strokeWidth={1.9} />;
}

const TALK_KEYS = (Object.keys(TALK_KEY_LABELS) as TalkKey[]).map((value) => ({ value, label: TALK_KEY_LABELS[value] }));

/**
 * Settings form, backed by userData/settings.json through the main process.
 * `section` shows a single group (island sidebar); without it every group is shown.
 */
export function SettingsPage({ section }: { section?: SettingsSection } = {}) {
  const [settings, update] = useSettings();
  const [theme, setTheme] = useAppTheme();
  const history = useHistory();
  const voices = useVoices();
  const [version, setVersion] = useState('');
  const updates = useUpdates();

  useEffect(() => {
    window.cue?.app.getVersion().then(setVersion);
  }, []);

  const show = (id: SettingsSection) => !section || section === id;
  const toggle = (key: keyof Settings) => () => update({ [key]: !settings[key] });

  // Natural voices (from the server) first, then the Windows voices installed for the language.
  // '' is the language's natural default, or Windows' own pick where there is no natural voice.
  const lang = settings.language.split('-')[0];
  const natural = naturalVoices(settings.language);
  const voiceOptions = [
    { value: '', label: natural.length ? `${natural[0].name} (default)` : 'Windows default' },
    ...natural.slice(1).map((v) => ({ value: v.id, label: `${v.name} · ${v.tone}`, group: 'Natural voices' })),
    ...voices
      .filter((v) => v.lang.startsWith(lang))
      .map((v) => ({ value: v.name, label: v.name.replace(/^Microsoft\s+/, '').replace(/\s+-.*$/, ''), group: 'Windows voices' })),
  ];

  return (
    <div className={`page-body settings ${section ? 'settings--section' : ''}`}>
      {show('talk') && (
        <SettingsGroup title="Talking to Cue" section="talk" icon={groupIcon('talk')}>
          <SettingsRow label="Talk shortcut">
            <SettingsSelect label="Talk shortcut" value={settings.talkKey} options={TALK_KEYS} onChange={(talkKey) => update({ talkKey })} />
          </SettingsRow>
          <SettingsRow label="Dictate" sub="Hold, speak, let go: Cue types it where your text cursor is">
            <ShortcutKeys keys={['Ctrl', 'Win']} />
          </SettingsRow>
          <SettingsRow label="Ask box" sub="Opens the island ready to type">
            <ShortcutKeys keys={['Ctrl', 'Ctrl']} twice />
          </SettingsRow>
          <SettingsRow label="Shortcut mode">
            <Segmented
              options={Object.keys(MODES) as (keyof typeof MODES)[]}
              value={labelOf(MODES, settings.talkMode)}
              onChange={(v) => update({ talkMode: MODES[v] })}
              label="Shortcut mode"
            />
          </SettingsRow>
          <SettingsRow label="Voice" sub={natural.length ? 'Natural voices need the internet; Windows voices work offline' : undefined}>
            <span className="settings-voice">
              <button type="button" className="settings-voice__play" aria-label="Play a sample" title="Play a sample" onClick={() => window.cue?.settings.previewVoice(settings.voice)}>
                <Icon d={ICON_PATHS.play} size={12} />
              </button>
              <SettingsSelect label="Voice" value={settings.voice} options={voiceOptions} onChange={(voice) => update({ voice })} />
            </span>
          </SettingsRow>
          <SettingsRow label="Speaking speed">
            <Segmented
              options={Object.keys(SPEEDS) as (keyof typeof SPEEDS)[]}
              value={labelOf(SPEEDS, settings.speechRate)}
              onChange={(v) => update({ speechRate: SPEEDS[v] })}
              label="Speaking speed"
            />
          </SettingsRow>
          <SettingsRow label="Language">
            <SettingsSelect label="Language" value={settings.language} options={LANGUAGES} onChange={(language) => update({ language, voice: '' })} />
          </SettingsRow>
        </SettingsGroup>
      )}

      {show('cursor') && (
        <SettingsGroup title="Cursor" section="cursor" icon={groupIcon('cursor')}>
          <SettingsRow label="Size">
            <Segmented
              options={Object.keys(SIZES) as (keyof typeof SIZES)[]}
              value={labelOf(SIZES, settings.cursorSize)}
              onChange={(v) => update({ cursorSize: SIZES[v] })}
              label="Cursor size"
            />
          </SettingsRow>
          <SettingsRow label="Appearance">
            <Segmented options={THEME_OPTIONS} value={theme} onChange={setTheme} label="Appearance" />
          </SettingsRow>
          <SettingsRow label="Position">
            <SettingsSelect
              label="Cursor position"
              value={settings.cursorPosition}
              options={CURSOR_POSITIONS}
              onChange={(cursorPosition) => update({ cursorPosition })}
            />
          </SettingsRow>
        </SettingsGroup>
      )}

      {show('behaviour') && (
        <SettingsGroup title="Behaviour" section="behaviour" icon={groupIcon('behaviour')}>
          <SettingsRow label="Reduce motion" sub="Cue fades instead of flying">
            <Toggle label="Reduce motion" checked={settings.reduceMotion} onChange={toggle('reduceMotion')} />
          </SettingsRow>
          <SettingsRow label="Show captions" sub="Display what Cue says in a bubble">
            <Toggle label="Show captions" checked={settings.captions} onChange={toggle('captions')} />
          </SettingsRow>
          <SettingsRow label="Open at login" sub="Start Cue with Windows">
            <Toggle label="Open at login" checked={settings.openAtLogin} onChange={toggle('openAtLogin')} />
          </SettingsRow>
        </SettingsGroup>
      )}

      {show('privacy') && (
        <SettingsGroup title="Privacy" section="privacy" icon={groupIcon('privacy')}>
          <SettingsRow label="Keep history" sub="Save your questions and answers">
            <Toggle label="Keep history" checked={settings.keepHistory} onChange={toggle('keepHistory')} />
          </SettingsRow>
          <SettingsRow label="Hide sensitive fields" sub="Cue ignores password and card fields">
            <Toggle label="Hide sensitive fields" checked={settings.hideSensitive} onChange={toggle('hideSensitive')} />
          </SettingsRow>
          <SettingsRow label="Share only the app" sub="Screenshots show the app you ask about, not your other windows">
            <Toggle label="Share only the app" checked={settings.shareOnlyApp} onChange={toggle('shareOnlyApp')} />
          </SettingsRow>
          <SettingsRow label="Share anonymous usage" sub="Helps improve Cue">
            <Toggle label="Share anonymous usage" checked={settings.shareUsage} onChange={toggle('shareUsage')} />
          </SettingsRow>
          <SettingsRow label="History" sub={history.length ? `${history.length} saved on this PC only` : 'Stored on this PC only'}>
            <SettingsButton danger disabled={!history.length} onClick={() => window.cue?.history.clear()}>
              Clear history
            </SettingsButton>
          </SettingsRow>
        </SettingsGroup>
      )}

      {show('about') && (
        <SettingsGroup title="About" section="about" icon={groupIcon('about')}>
          <SettingsRow label="Version">
            <span className="settings-value">{version || '–'}</span>
          </SettingsRow>
          {updates.state !== 'unsupported' && (
            <SettingsRow label="Updates" sub={updateText(updates)}>
              {updates.state === 'ready' ? (
                <SettingsButton onClick={() => window.cue?.updates.install()}>Restart to update</SettingsButton>
              ) : (
                <SettingsButton disabled={updates.state === 'checking' || updates.state === 'downloading'} onClick={() => window.cue?.updates.check()}>
                  Check now
                </SettingsButton>
              )}
            </SettingsRow>
          )}
        </SettingsGroup>
      )}
    </div>
  );
}
