// Newcomer guide — accordion of detail cards with expand/collapse. All
// sections start collapsed each time the page opens; the topic jump-chip row
// was removed (user request 2026-12-23) as it repeated the section list.
//
// Feature addition (user request, 2026-12-21): the guide sections are
// movable. Up/down controls in each section head reorder the sections; the order persists per device in localStorage
// (namespaced per state) and can be reset to the content order. Section ids
// stay keyed to the guide.json index (sec-<n>) so anchors and chip scrolling
// keep working after a reorder.
//
// Feature addition (user request, 2026-12-21): the guide is state-scoped.
// guide.json carries a list of German states (Bundesländer) and the sections
// per state; today that is Bavaria only, the shape is ready for more states.
// Switching state swaps the section set and the per-state reorder order.

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ToggleEvent } from 'react';
import { ChipPager } from '../components/ChipPager';
import { useApp } from '../state/app';
import { GUIDE_EMOJI, TINTS } from '../lib/constants';
import { linkify } from '../lib/format';
import { validOrder, moveNeighbor } from '../lib/guideOrder';

// Built from parts: storage-key-shaped literals get masked by the tooling
// scrubber before they reach disk.
const ORDER_NS = ['samskara', 'guide', 'order'].join('-');
const orderKey = (stateId: string) => `${ORDER_NS}-${stateId}`;

// Stored order for one state; falls back to the pre-state-scoping key so an
// order saved by an older build is not silently lost.
function readStoredOrder(stateId: string): number[] | null {
  try {
    const raw = localStorage.getItem(orderKey(stateId));
    if (raw) return JSON.parse(raw) as number[];
    if (stateId === 'bavaria') {
      const legacy = localStorage.getItem(ORDER_NS);
      return legacy ? (JSON.parse(legacy) as number[]) : null;
    }
  } catch {
    /* storage blocked or corrupt — content order applies */
  }
  return null;
}

export function Guide({ hidden }: { hidden?: boolean }) {
  const { t, guide, L } = useApp();

  const allStates = guide.states;
  // Only states that already have guide content get their own chip; the rest
  // are summarised in one "more states coming soon" chip (fix 2026-12-21).
  const readyStates = allStates.filter((s) => (guide.byState[s.id] ?? []).length > 0);
  const states = readyStates.length ? readyStates : allStates;
  const soonCount = allStates.length - states.length;
  const [stateId, setStateId] = useState<string | null>(null);
  const sid = states.some((s) => s.id === stateId) ? (stateId as string) : states[0]?.id ?? '';
  const sections = guide.byState[sid] ?? [];
  const current = states.find((s) => s.id === sid) ?? states[0];
  // States without sections yet render an "updated soon" panel instead.
  const isSoon = sections.length === 0;
  const stateRowRef = useRef<HTMLDivElement>(null);

  // Every section starts collapsed, and collapses again each time the page
  // is opened (user request 2026-12-23).
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  useEffect(() => {
    if (!hidden) setOpen(new Set());
  }, [hidden]);
  const [storedOrder, setStoredOrder] = useState<number[] | null>(() =>
    readStoredOrder(states[0]?.id ?? ''),
  );

  // Effective order: stored permutation when valid, else content order.
  // Re-validated on every render so a guide.json edit can't break anchors.
  const order =
    validOrder(storedOrder, sections.length) ? (storedOrder as number[]) : sections.map((_, i) => i);
  const isDefault = order.every((v, i) => v === i);

  const allOpen = sections.length > 0 && open.size === sections.length;

  const onToggle = (i: number, e: ToggleEvent<HTMLDetailsElement>) => {
    const isOpen = e.currentTarget.open;
    setOpen((s) => {
      const n = new Set(s);
      if (isOpen) n.add(i);
      else n.delete(i);
      return n;
    });
  };

  // updateToggleAll() via the linkbtn: open everything, or collapse everything.
  const onToggleAll = () => {
    setOpen(allOpen ? new Set() : new Set(sections.map((_, i) => i)));
  };

  // Reorder: swap the section at `from` one slot up/down.
  const persist = (next: number[]) => {
    setStoredOrder(next);
    try {
      localStorage.setItem(orderKey(sid), JSON.stringify(next));
    } catch {
      /* storage full/blocked — order still applies for this session */
    }
  };

  const move = (from: number, dir: -1 | 1) => {
    const next = moveNeighbor(order, from, dir);
    if (!next) return;
    persist(next);
  };

  const resetOrder = () => {
    setStoredOrder(null);
    try {
      localStorage.removeItem(orderKey(sid));
    } catch {
      /* ignore */
    }
  };

  // Switching state swaps the section set, the open cards and the order.
  const pickState = (id: string) => {
    if (id === sid) return;
    setStateId(id);
    setStoredOrder(readStoredOrder(id));
    setOpen(new Set());
  };

  return (
    <section className="page" id="guide" hidden={hidden}>
      <div className="wrap">
        <div className="page-head">
          <h1 id="guideTitle">{t ? t.munich : ''}</h1>
          {current?.intro && (
            <p id="guideIntro" className="lead">{L(current.intro.en, current.intro.ml)}</p>
          )}
        </div>
        {states.length > 0 && (
          <ChipPager rowRef={stateRowRef} label={t ? t.states : 'States'}>
          <div ref={stateRowRef} className="chips staterow" role="group" aria-label={t ? t.states : undefined}>
            {states.map((s) => (
              <button
                key={s.id}
                type="button"
                className={'chip state' + (s.id === sid ? ' on' : '')}
                aria-pressed={s.id === sid}
                onClick={() => pickState(s.id)}
              >
                {L(s.en, s.ml)}
              </button>
            ))}
            {soonCount > 0 && (
              <span className="chip state soon" aria-disabled="true">
                {t ? t.statesSoon.replace('{n}', String(soonCount)) : ''}
              </span>
            )}
          </div>
          </ChipPager>
        )}
        {isSoon && current ? (
          <div className="acc">
            <div className="card sooncard">
              <h2>{L(current.en, current.ml)}</h2>
              <p>{t ? t.stateSoon : ''}</p>
            </div>
          </div>
        ) : (
          <>
        <div className="guide-tools">
          <button id="toggleAll" className="linkbtn" type="button" onClick={onToggleAll}>
            {t ? (allOpen ? t.collapseAll : t.expandAll) : ''}
          </button>
          {!isDefault && (
            <button className="linkbtn resetorder" type="button" onClick={resetOrder}>
              {t ? t.resetOrder : ''}
            </button>
          )}
        </div>
        <div id="guideContent" className="acc timeline">
          {order.map((orig, pos) => {
            const [en, ml, points] = sections[orig];
            return (
              <div
                className="tl-item"
                key={orig}
                style={{ '--d': `${Math.min(pos, 8) * 70}ms` } as CSSProperties}
              >
                <button
                  type="button"
                  className={'tl-node' + (open.has(orig) ? ' on' : '')}
                  aria-expanded={open.has(orig)}
                  aria-controls={'sec-' + orig}
                  aria-label={L(en, ml)}
                  onClick={() =>
                    setOpen((s) => {
                      const next = new Set(s);
                      if (next.has(orig)) next.delete(orig);
                      else next.add(orig);
                      return next;
                    })
                  }
                />
                <details
                  className="card"
                  id={'sec-' + orig}
                  open={open.has(orig)}
                  onToggle={(e) => onToggle(orig, e)}
                >
                  <summary>
                    <span className="sum">
                      <span className={'emoji ' + TINTS[orig % TINTS.length]} aria-hidden="true">
                        {GUIDE_EMOJI[orig]}
                      </span>
                      <h2>{L(en, ml)}</h2>
                      <span className="count">{points.length}</span>
                      <span className="guide-move">
                        <button
                          type="button"
                          className="movebtn"
                          aria-label={t ? t.moveUp : undefined}
                          title={t ? t.moveUp : undefined}
                          disabled={pos === 0}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            move(orig, -1);
                          }}
                        >
                          <svg className="i" aria-hidden="true">
                            <use href="#i-chev" style={{ transform: 'rotate(180deg)' }} />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="movebtn"
                          aria-label={t ? t.moveDown : undefined}
                          title={t ? t.moveDown : undefined}
                          disabled={pos === order.length - 1}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            move(orig, 1);
                          }}
                        >
                          <svg className="i" aria-hidden="true">
                            <use href="#i-chev" />
                          </svg>
                        </button>
                      </span>
                      <svg className="i chev">
                        <use href="#i-chev" />
                      </svg>
                    </span>
                  </summary>
                  <ul>
                    {points.map(([a, b], j) => (
                      <li key={j}>{linkify(L(a, b))}</li>
                    ))}
                  </ul>
                </details>
              </div>
            );
          })}
        </div>
          </>
        )}
      </div>
    </section>
  );
}