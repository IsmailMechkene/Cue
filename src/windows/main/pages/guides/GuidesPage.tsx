import { useState } from 'react';
import { SAVED_GUIDES } from '../../../../data/guides';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon } from '../../../../components/icons';
import { GuideRow } from './GuideRow';
import './guides.css';

/** Saved multi-step guides. One row is expanded at a time to preview its steps. */
export function GuidesPage() {
  const [openId, setOpenId] = useState<string | null>(null);

  if (SAVED_GUIDES.length === 0) {
    return (
      <div className="page-body guides-empty">
        <Icon d={ICON_PATHS.guides} size={28} />
        <span className="guides-empty__title">No guides yet</span>
        <span className="guides-empty__sub">Ask Cue for something with several steps, then save it as a guide.</span>
      </div>
    );
  }

  return (
    <div className="page-body guides">
      <p className="guides__intro">Saved walkthroughs. Cue points at each step while you click.</p>
      {SAVED_GUIDES.map((guide) => (
        <GuideRow
          key={guide.id}
          guide={guide}
          open={openId === guide.id}
          onToggle={() => setOpenId((id) => (id === guide.id ? null : guide.id))}
        />
      ))}
    </div>
  );
}
