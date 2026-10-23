import { useState } from 'react';
import { Kbd, Segmented, Toggle } from '../../../../components/ui';
import { SettingsGroup, SettingsRow, SettingsSelect, SettingsButton } from './SettingsRow';
import './settings.css';

const THEMES = ['Light', 'Dark', 'Auto'] as const;
type Theme = (typeof THEMES)[number];

/** Settings form. Values are local view state only; nothing is persisted. */
export function SettingsPage() {
  const [mode, setMode] = useState('Hold');
  const [speed, setSpeed] = useState('Normal');
  const [size, setSize] = useState('Medium');
  const [theme, setTheme] = useState<Theme>('Auto');
  const [toggles, setToggles] = useState({
    reduceMotion: false,
    captions: true,
    openAtLogin: true,
    keepHistory: true,
    hideSensitive: true,
    shareUsage: false,
  });

  const flip = (key: keyof typeof toggles) => () => setToggles((t) => ({ ...t, [key]: !t[key] }));

  const pickTheme = (value: Theme) => {
    setTheme(value);
    // Preview only: lets the Appearance control switch the page theme.
    if (value === 'Auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value.toLowerCase();
  };

  return (
    <div className="page-body settings">
      <SettingsGroup title="Talking to Cue">
        <SettingsRow label="Talk shortcut">
          <Kbd>Right Ctrl</Kbd>
        </SettingsRow>
        <SettingsRow label="Shortcut mode">
          <Segmented options={['Hold', 'Tap to start']} value={mode} onChange={setMode} label="Shortcut mode" />
        </SettingsRow>
        <SettingsRow label="Voice">
          <SettingsSelect value="Ava" />
        </SettingsRow>
        <SettingsRow label="Speaking speed">
          <Segmented options={['Slower', 'Normal', 'Faster']} value={speed} onChange={setSpeed} label="Speaking speed" />
        </SettingsRow>
        <SettingsRow label="Language">
          <SettingsSelect value="English (UK)" />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Cursor">
        <SettingsRow label="Size">
          <Segmented options={['Small', 'Medium', 'Large']} value={size} onChange={setSize} label="Cursor size" />
        </SettingsRow>
        <SettingsRow label="Appearance">
          <Segmented options={THEMES} value={theme} onChange={pickTheme} label="Appearance" />
        </SettingsRow>
        <SettingsRow label="Position">
          <SettingsSelect value="Beside pointer" />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Behaviour">
        <SettingsRow label="Reduce motion" sub="Cue fades instead of flying">
          <Toggle label="Reduce motion" checked={toggles.reduceMotion} onChange={flip('reduceMotion')} />
        </SettingsRow>
        <SettingsRow label="Show captions" sub="Display what Cue says in a bubble">
          <Toggle label="Show captions" checked={toggles.captions} onChange={flip('captions')} />
        </SettingsRow>
        <SettingsRow label="Open at login" sub="Start Cue with Windows">
          <Toggle label="Open at login" checked={toggles.openAtLogin} onChange={flip('openAtLogin')} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Privacy">
        <SettingsRow label="Keep history" sub="Save your questions and answers">
          <Toggle label="Keep history" checked={toggles.keepHistory} onChange={flip('keepHistory')} />
        </SettingsRow>
        <SettingsRow label="Hide sensitive fields" sub="Cue ignores password and card fields">
          <Toggle label="Hide sensitive fields" checked={toggles.hideSensitive} onChange={flip('hideSensitive')} />
        </SettingsRow>
        <SettingsRow label="Share anonymous usage" sub="Helps improve Cue">
          <Toggle label="Share anonymous usage" checked={toggles.shareUsage} onChange={flip('shareUsage')} />
        </SettingsRow>
        <SettingsRow label="History" sub="Stored on this PC only">
          <SettingsButton danger>Clear history</SettingsButton>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="About">
        <SettingsRow label="Version">
          <span className="settings-value">1.0.3</span>
        </SettingsRow>
        <SettingsRow label="Updates" sub="Checked today at 9:02">
          <SettingsButton>Check now</SettingsButton>
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
