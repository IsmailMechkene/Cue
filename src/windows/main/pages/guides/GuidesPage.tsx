import { useState } from 'react';
import { SAVED_GUIDES } from '../../../../data/guides';
import { useGuides } from '../../../../hooks/useGuides';
import { guideRows } from '../../../../lib/format';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon } from '../../../../components/icons';
import { GuideRow } from './GuideRow';
import './guides.css';

/** Saved multi-step guides. One row is expanded at a time to preview its steps. */
export function GuidesPage({ live = false }: { live?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const stored = useGuides();
  const guides = live ? guideRows(stored) : SAVED_GUIDES;

  if (guides.length === 0) {
    return (
      <div className="page-body guides-empty">
        <Icon d={ICON_PATHS.guides} size={28} />
        <span className="guides-empty__title">No guides yet</span>
        <span className="guides-empty__sub">Ask Cue for something with several steps. Guides you finish are saved here.</span>
      </div>
    );
  }

  return (
    <div className="page-body guides">
      <p className="guides__intro">Saved walkthroughs. Cue points at each step while you click.</p>
      {guides.map((guide) => (
        <GuideRow
          key={guide.id}
          guide={guide}
          onRun={() => window.cue?.guides.run(guide.id)}
          open={openId === guide.id}
          onToggle={() => setOpenId((id) => (id === guide.id ? null : guide.id))}
        />
      ))}
    </div>
  );
}
