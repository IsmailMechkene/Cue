import type { ReactNode } from 'react';
import { interpolate } from 'remotion';
import { AppWindow } from './kit';
import './apps.css';

/** Where app windows sit on the screen (screen px), and their targets in the same space. */
export const WIN = { x: 404, y: 62, w: 836, h: 590 };
const BODY_Y = WIN.y + 34;

export type Rect = { x: number; y: number; w: number; h: number };
export const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
/** Where Cue's tip sits when pointing at a rect: just off its lower right corner. */
export const tipFor = (r: Rect) => ({ x: r.x + r.w + 4, y: r.y + r.h + 4 });

// ------------------------------------------------------------------ Cutline (video editor)

export const CUT = {
  export: { x: WIN.x + WIN.w - 14 - 74, y: BODY_Y + 5, w: 74, h: 24 } as Rect,
  menus: ['File', 'Edit', 'Clip', 'Effects', 'Render', 'View', 'Help'],
  menuX: (i: number) => WIN.x + 14 + i * 52,
};

export function Cutline({ playhead = 0.32, exportPressed = false, dialog = 0 }: { playhead?: number; exportPressed?: boolean; dialog?: number }) {
  return (
    <AppWindow {...WIN} title="Cutline — Summer trip.cut" icon="demo-tile--cutline" dark>
      <div className="cut-menu">
        {CUT.menus.map((m) => (
          <span key={m}>{m}</span>
        ))}
        <span className={`cut-export ${exportPressed ? 'cut-export--pressed' : ''}`}>Export</span>
      </div>
      <div className="cut-main">
        <div className="cut-bin">
          <div className="cut-label">Media</div>
          {['beach', 'road', 'city', 'dusk', 'surf', 'night'].map((k) => (
            <div key={k} className={`cut-thumb cut-thumb--${k}`} />
          ))}
        </div>
        <div className="cut-preview">
          <div className="cut-frame">
            <div className="cut-sun" />
            <div className="cut-hills cut-hills--back" />
            <div className="cut-hills cut-hills--front" />
            <div className="cut-sea" />
          </div>
          <div className="cut-transport">
            <i />
            <i className="cut-play" />
            <i />
            <span>00:01:12:08</span>
          </div>
        </div>
        <div className="cut-inspector">
          <div className="cut-label">Inspector</div>
          {['Opacity', 'Scale', 'Rotation', 'Volume', 'Speed'].map((p, i) => (
            <div key={p} className="cut-prop">
              <span>{p}</span>
              <b style={{ width: `${[78, 55, 20, 66, 40][i]}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="cut-timeline">
        <div className="cut-tools">
          {['select', 'blade', 'hand', 'zoom', 'snap', 'link'].map((t) => (
            <i key={t} className={`cut-tool cut-tool--${t}`} />
          ))}
        </div>
        <div className="cut-ruler">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i}>{`00:${String(i * 10).padStart(2, '0')}`}</span>
          ))}
        </div>
        <div className="cut-tracks">
          <div className="cut-track">
            <i className="cut-clip cut-clip--v" style={{ left: '2%', width: '24%' }} />
            <i className="cut-clip cut-clip--v" style={{ left: '27%', width: '31%' }} />
            <i className="cut-clip cut-clip--v" style={{ left: '59%', width: '22%' }} />
          </div>
          <div className="cut-track">
            <i className="cut-clip cut-clip--t" style={{ left: '12%', width: '14%' }} />
            <i className="cut-clip cut-clip--t" style={{ left: '63%', width: '12%' }} />
          </div>
          <div className="cut-track">
            <i className="cut-clip cut-clip--a" style={{ left: '2%', width: '79%' }} />
          </div>
          <div className="cut-playhead" style={{ left: `${playhead * 100}%` }} />
        </div>
      </div>
      {dialog > 0 && (
        <div className="cut-dialog" style={{ opacity: dialog, transform: `translate(-50%, -50%) scale(${0.96 + dialog * 0.04})` }}>
          <div className="cut-dialog__title">Export video</div>
          <div className="cut-dialog__row">
            <span>Format</span>
            <b>MP4 (H.264)</b>
          </div>
          <div className="cut-dialog__row">
            <span>Resolution</span>
            <b>1920 × 1080</b>
          </div>
          <div className="cut-dialog__go">Export</div>
        </div>
      )}
    </AppWindow>
  );
}

// ------------------------------------------------------------------ Sheets (spreadsheet)

const SH_TABS = ['File', 'Home', 'Insert', 'Data', 'Review', 'View'];
const SH_TAB_X = (i: number) => WIN.x + 14 + i * 58;
export const SHEET = {
  insertTab: { x: SH_TAB_X(2), y: BODY_Y + 6, w: 52, h: 24 } as Rect,
  chartBtn: { x: WIN.x + 14 + 2 * 70, y: BODY_Y + 38, w: 62, h: 54 } as Rect,
  columnOpt: { x: WIN.x + 14 + 2 * 70 + 6, y: BODY_Y + 100, w: 150, h: 30 } as Rect,
  sheetTab: { x: WIN.x + 60, y: WIN.y + WIN.h - 28, w: 96, h: 22 } as Rect,
  /** The sheet tab's context menu: 4 items of 26 px under 4 px padding, ending 2 px above the tab. */
  ctxTop: WIN.y + WIN.h - 28 - 114,
  deleteItem: { x: WIN.x + 64, y: WIN.y + WIN.h - 28 - 114 + 4 + 3 * 26, w: 152, h: 26 } as Rect,
};
const DATA = [
  ['Month', 'Sales', 'Cost', 'Margin'],
  ['Jan', '12,400', '8,100', '35%'],
  ['Feb', '15,900', '9,300', '42%'],
  ['Mar', '14,200', '8,800', '38%'],
  ['Apr', '18,700', '10,200', '45%'],
  ['May', '21,300', '11,000', '48%'],
  ['Jun', '24,800', '12,100', '51%'],
];

export function Sheets({
  tab = 'Home',
  chartMenu = 0,
  chart = 0,
  selected = false,
  pressed,
  contextMenu = 0,
}: {
  tab?: 'Home' | 'Insert';
  chartMenu?: number;
  chart?: number;
  selected?: boolean;
  pressed?: 'insert' | 'chart' | 'column';
  contextMenu?: number;
}) {
  const home = ['Paste', 'Font', 'Align', 'Number', 'Styles', 'Cells'];
  const insert = ['Table', 'Picture', 'Chart', 'Shapes', 'Link', 'Text'];
  return (
    <AppWindow {...WIN} title="Quarterly report.xsheet" icon="demo-tile--sheets">
      <div className="sh-tabs">
        {SH_TABS.map((t) => (
          <span key={t} className={`${t === tab ? 'sh-tab--on' : ''} ${pressed === 'insert' && t === 'Insert' ? 'sh--pressed' : ''}`}>
            {t}
          </span>
        ))}
      </div>
      <div className="sh-ribbon">
        {(tab === 'Insert' ? insert : home).map((b) => (
          <span key={b} className={`sh-btn sh-btn--${b.toLowerCase()} ${pressed === 'chart' && b === 'Chart' ? 'sh--pressed' : ''}`}>
            <i />
            {b}
          </span>
        ))}
      </div>
      <div className="sh-formula">
        <span>A1</span>
        <i>fx</i>
        <b>Month</b>
      </div>
      <div className="sh-grid">
        <div className="sh-row sh-row--head">
          <span className="sh-num" />
          {'ABCDEFGHI'.split('').map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        {Array.from({ length: 16 }, (_, r) => (
          <div key={r} className="sh-row">
            <span className="sh-num">{r + 1}</span>
            {'ABCDEFGHI'.split('').map((c, ci) => {
              const v = DATA[r]?.[ci];
              const sel = selected && r < 7 && ci < 3;
              return (
                <span key={c} className={`${r === 0 && v ? 'sh-cell--head' : ''} ${sel ? 'sh-cell--sel' : ''} ${ci > 0 && r > 0 && v ? 'sh-cell--num' : ''}`}>
                  {v}
                </span>
              );
            })}
          </div>
        ))}
        {selected && <div className="sh-selection" />}
        {chart > 0 && <SheetChart t={chart} />}
      </div>
      <div className="sh-sheets">
        <span className="sh-sheets__add">+</span>
        <span className="sh-sheets__tab sh-sheets__tab--on">Sales 2026</span>
        <span className="sh-sheets__tab">Costs</span>
      </div>
      {chartMenu > 0 && (
        <div className="sh-menu" style={{ left: SHEET.chartBtn.x - WIN.x, top: SHEET.chartBtn.y + SHEET.chartBtn.h + 4 - BODY_Y, opacity: chartMenu, transform: `translateY(${(1 - chartMenu) * -6}px)` }}>
          {['Column', 'Line', 'Pie', 'Area'].map((o) => (
            <span key={o} className={`sh-menu__item sh-menu__item--${o.toLowerCase()} ${pressed === 'column' && o === 'Column' ? 'sh--pressed' : ''}`}>
              <i />
              {o}
            </span>
          ))}
        </div>
      )}
      {contextMenu > 0 && (
        <div className="sh-ctx" style={{ left: SHEET.sheetTab.x - WIN.x, top: SHEET.ctxTop - BODY_Y, opacity: contextMenu }}>
          <span>Rename</span>
          <span>Duplicate</span>
          <span>Move to end</span>
          <span className="sh-ctx__danger">Delete sheet</span>
        </div>
      )}
    </AppWindow>
  );
}

function SheetChart({ t }: { t: number }) {
  const vals = [12.4, 15.9, 14.2, 18.7, 21.3, 24.8];
  return (
    <div className="sh-chart" style={{ opacity: Math.min(1, t * 3), transform: `scale(${0.96 + Math.min(1, t * 3) * 0.04})` }}>
      <div className="sh-chart__title">Sales by month</div>
      <div className="sh-chart__plot">
        {vals.map((v, i) => {
          const g = interpolate(t, [0.15 + i * 0.08, 0.55 + i * 0.08], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <div key={i} className="sh-chart__col">
              <b style={{ height: `${(v / 26) * 100 * g}%` }} />
              <span>{DATA[i + 1][0]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Mail (compose)

export const MAIL = { body: { x: WIN.x + 30, y: BODY_Y + 150, w: WIN.w - 60, h: 200 } as Rect };

export function Mail({ body }: { body: ReactNode }) {
  return (
    <AppWindow {...WIN} title="New message" icon="demo-tile--mail">
      <div className="ml-bar">
        <span className="ml-send">Send</span>
        <span>Attach</span>
        <span>Format</span>
      </div>
      <div className="ml-field">
        <i>To</i>
        <span className="ml-chip">Sam Rivera</span>
      </div>
      <div className="ml-field">
        <i>Subject</i>
        <b>Summer trip video</b>
      </div>
      <div className="ml-body">{body}</div>
    </AppWindow>
  );
}

// ------------------------------------------------------------------ Web (account + payment form)

export const WEB = {
  avatar: { x: WIN.x + WIN.w - 170, y: BODY_Y + 52, w: 150, h: 30 } as Rect,
  fields: [
    { label: 'Email', value: 'alex.morgan@mail.com', y: 0 },
    { label: 'Password', value: '••••••••••••', y: 1 },
    { label: 'Card number', value: '4929 1234 5678 9012', y: 2 },
  ],
};

export function Web({ redact = 0, scan = -1 }: { redact?: number; scan?: number }) {
  const blur = `blur(${redact * 7}px)`;
  return (
    <AppWindow {...WIN} title="Checkout — Pine & Peak" icon="demo-tile--web">
      <div className="wb-address">
        <i />
        <span>pineandpeak.example/checkout</span>
      </div>
      <div className="wb-top">
        <b>Pine &amp; Peak</b>
        <span className="wb-user">
          <i style={{ filter: blur }} />
          <span style={{ filter: blur }}>Alex Morgan</span>
          {redact > 0.5 && <em className="wb-tag" style={{ opacity: (redact - 0.5) * 2 }}>hidden</em>}
        </span>
      </div>
      <div className="wb-page">
        <div className="wb-form">
          <h3>Account and payment</h3>
          {WEB.fields.map((f) => (
            <div key={f.label} className="wb-field">
              <label>{f.label}</label>
              <div className="wb-input">
                <span style={{ filter: blur }}>{f.value}</span>
                {redact > 0.5 && <em className="wb-tag" style={{ opacity: (redact - 0.5) * 2 }}>hidden on your PC</em>}
              </div>
            </div>
          ))}
          <div className="wb-row">
            <div className="wb-field">
              <label>Expiry</label>
              <div className="wb-input">08 / 28</div>
            </div>
            <div className="wb-field">
              <label>CVC</label>
              <div className="wb-input">
                <span style={{ filter: blur }}>123</span>
              </div>
            </div>
          </div>
          <span className="wb-pay">Pay $248.00</span>
        </div>
        <div className="wb-summary">
          <h4>Order summary</h4>
          <p>
            <span>Trail backpack 28L</span>
            <b>$129.00</b>
          </p>
          <p>
            <span>Rain shell</span>
            <b>$109.00</b>
          </p>
          <p>
            <span>Shipping</span>
            <b>$10.00</b>
          </p>
          <p className="wb-total">
            <span>Total</span>
            <b>$248.00</b>
          </p>
        </div>
      </div>
      {scan >= 0 && scan <= 1 && <div className="wb-scan" style={{ top: `${scan * 100}%` }} />}
    </AppWindow>
  );
}
