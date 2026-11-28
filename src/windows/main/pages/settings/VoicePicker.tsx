import type { ComponentType } from 'react';
import { Flame, Gem, Laptop, Moon, Sparkles, Sun, Wind } from 'lucide-react';
import { groupByMood, type VoiceMood } from '../../../../lib/voiceMoods';
import type { NaturalVoice } from '../../../../types';

const MOOD_ICONS: Record<VoiceMood, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  warm: Flame,
  bright: Sun,
  calm: Wind,
  deep: Moon,
  clear: Gem,
  other: Sparkles,
};

interface Props {
  /** Settings → voice: a natural voice id, a Windows voice name, or '' for the default. */
  value: string;
  /** The server's voices, default first. */
  natural: NaturalVoice[];
  /** Windows voices installed for the language (full names). */
  windows: string[];
  onChange: (voice: string) => void;
}

const shortWindowsName = (name: string) => name.replace(/^Microsoft\s+/, '').replace(/\s+(Desktop|Online.*)?\s*-.*$/, '');

/**
 * The Voice tab's grid: natural voices grouped by how they sound, then the offline Windows
 * voices. Picking a card selects it and plays a sample.
 */
export function VoicePicker({ value, natural, windows, onChange }: Props) {
  // '' is the default: the server's first voice, or Windows' own pick when there is none.
  const selected = value || natural[0]?.id || windows[0] || '';
  const pick = (voice: string) => {
    onChange(voice);
    window.cue?.settings.previewVoice(voice);
  };

  return (
    <div className="voice-picker">
      {natural.length === 0 && (
        <p className="voice-picker__note">Natural voices appear here when Cue’s server is reachable. Until then, Cue speaks with a Windows voice.</p>
      )}
      {groupByMood(natural).map((group) => {
        const MoodIcon = MOOD_ICONS[group.id];
        return (
          <section key={group.id} className="voice-picker__group" aria-label={group.label}>
            <h4 className="voice-picker__heading">
              {group.label}
              <span className="voice-picker__blurb">{group.blurb}</span>
            </h4>
            <div className="voice-picker__grid">
              {group.voices.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`voice-card voice-card--${group.id} ${v.id === selected ? 'voice-card--selected' : ''}`}
                  aria-pressed={v.id === selected}
                  title={v.tone ? `${v.name}: ${v.tone}` : v.name}
                  onClick={() => pick(v.id)}
                >
                  <span className="voice-card__icon">
                    <MoodIcon size={17} strokeWidth={1.8} />
                  </span>
                  <span className="voice-card__name">{v.name}</span>
                  <span className="voice-card__tone">{v.tone.split(',')[0] || group.label}</span>
                  {v.id === natural[0]?.id && <span className="voice-card__badge">Default</span>}
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {windows.length > 0 && (
        <section className="voice-picker__group" aria-label="Windows voices">
          <h4 className="voice-picker__heading">
            Windows voices
            <span className="voice-picker__blurb">Work offline</span>
          </h4>
          <div className="voice-picker__grid">
            {windows.map((name) => (
              <button
                key={name}
                type="button"
                className={`voice-card voice-card--windows ${name === selected ? 'voice-card--selected' : ''}`}
                aria-pressed={name === selected}
                title={name}
                onClick={() => pick(name)}
              >
                <span className="voice-card__icon">
                  <Laptop size={17} strokeWidth={1.8} />
                </span>
                <span className="voice-card__name">{shortWindowsName(name)}</span>
                <span className="voice-card__tone">Windows</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
