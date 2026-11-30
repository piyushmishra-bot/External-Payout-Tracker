import { useState } from 'react';
import { formatDate, formatDateNumeric, FREQUENCY_LABEL, inr, pct } from '@eh/core';
import { SubHead, useApp, useLoad } from '../app';
import type { Overview, Payout } from '../api/types';
import { Confirm, Icon, initialsOf, Sheet, Skeleton, StatusBadge } from '../ui';
import { InvestmentSheet } from './AddFlow';
import { PayoutSheet } from './Payouts';

type Lot = Overview['holdings'][number];

/**
 * One external bond: investment details and its payouts.
 * Modelled on BondScanner's own holding page (Holdings → a bond): Investment details,
 * the investment entry, and Upcoming payout(s) on the right on desktop.
 */
export function BondScreen({ id }: { id: string }) {
  const { api, go, toast, refresh } = useApp();
  // Edit or remove from this page: a purchase (tap a transaction) or the whole bond.
  const [act, setAct] = useState<null | { kind: 'menu' | 'edit' | 'remove'; lot: Lot } | { kind: 'removeAll' }>(null);
  const [busy, setBusy] = useState(false);
  const ov = useLoad(() => api.overview('all'), []);
  const pays = useLoad(() => api.payouts({}), []);
  const [open, setOpen] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  // Opened by ISIN (one page per bond, whatever purchases it has); older links by a purchase id still work.
  const h = ov.data?.holdings.find((x) => x.isin === id) ?? ov.data?.holdings.find((x) => x.id === id);
  const back = () => go({ name: 'external' });

  if (!ov.data || !pays.data)
    return (
      <>
        <SubHead title="Bond details" onBack={back} />
        <div className="bs-page">
          <Skeleton h={220} />
        </div>
      </>
    );
  if (!h)
    return (
      <>
        <SubHead title="Bond details" onBack={back} />
        <div className="bs-page">
          <div className="bs-card empty">This bond is no longer in your external holdings.</div>
        </div>
      </>
    );

  const today = ov.data.today;
  // Every purchase of this bond (same ISIN) is shown here as one bond, each purchase as a transaction.
  const lots = ov.data.holdings.filter((x) => x.isin === h.isin).sort((a, b) => (b.investedOn ?? '').localeCompare(a.investedOn ?? ''));
  const ids = new Set(lots.map((x) => x.id));
  const units = lots.reduce((a, x) => a + x.units, 0);
  const invested = lots.every((x) => x.investedAmount != null) ? lots.reduce((a, x) => a + (x.investedAmount ?? 0), 0) : null;
  const events = pays.data.payouts.filter((e) => ids.has(e.holdingId));
  // One row per payout date: the purchases' payouts on that date added together.
  const byDate = [...events.reduce((m, e) => m.set(e.date, [...(m.get(e.date) ?? []), e]), new Map<string, Payout[]>()).values()].map(dateRow);
  const upcoming = byDate.filter((e) => e.date >= today);
  const past = byDate.filter((e) => e.date < today);

  // Only the details BondScanner's Holdings shows for a bond.
  const rows: [string, string][] = [
    ['ISIN', h.isin],
    ['Total units', String(units)],
    ['Total invested', invested ? inr(invested) : '–'],
    ['Maturity date', formatDateNumeric(h.maturityDate)],
  ];

  return (
    <>
      <SubHead title="Bond details" onBack={back} titleMobileOnly />
      <div className="bs-page bond-page">
        <div className="bond-main">
          <div className="bond-title">
            <span className="bs-logo" aria-hidden="true">
              {initialsOf(h.issuer)}
            </span>
            <span>
              <h2>{h.name}</h2>
              <span className="isin">
                {h.isin}
                {h.matured && ' · Matured'}
              </span>
            </span>
          </div>

          <h3 className="bs-h2">Investment details</h3>
          <div className="dtable">
            {rows.map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>

          <h3 className="bs-h2">Transactions</h3>
          <div className="wrap txn-tabs" role="group" aria-label="Transactions">
            <button className="chip" aria-pressed="true">
              Buy transactions
            </button>
          </div>
          <div className="txn-list">
            {lots.map((x) => (
              <button type="button" className="txn tap" key={x.id} onClick={() => setAct({ kind: 'menu', lot: x })} data-track="bond_txn_open">
                <span className="l">
                  <b>{x.investedOn ? `Invested on ${formatDateNumeric(x.investedOn)}` : 'Investment'}</b>
                  <span>Inv amt. {x.investedAmount ? inr(x.investedAmount) : '–'}</span>
                </span>
                <span className="r">
                  {x.purchaseYield != null && <b className="green">@{pct(x.purchaseYield)}</b>}
                  <span>Units {x.units}</span>
                </span>
                <Icon name="arrow-right-s-line" size={20} className="txn-chev" />
              </button>
            ))}
          </div>
          <button type="button" className="link-btn bond-remove" onClick={() => setAct({ kind: 'removeAll' })} data-track="bond_remove">
            Remove this bond
          </button>
        </div>

        <aside className="bond-side">
          <h3 className="bs-h2">Upcoming external payouts</h3>
          {upcoming.length ? (
            <div className="up-list">
              {/* The next payout; the rest open and close with View all / Hide. */}
              {upcoming.slice(0, showPast ? undefined : 1).map((e) => (
                <PayRow key={e.key} e={e} onOpen={setOpen} />
              ))}
              {upcoming.length > 1 && (
                <button className="up-toggle" onClick={() => setShowPast(!showPast)} aria-expanded={showPast} data-track="bond_payouts_toggle">
                  <u>{showPast ? 'Hide payouts' : `View all ${upcoming.length} payouts till maturity`}</u>
                  <Icon name={showPast ? 'arrow-up-s-line' : 'arrow-down-s-line'} size={18} />
                </button>
              )}
            </div>
          ) : (
            <div className="bs-card empty">No upcoming payouts. {h.matured ? 'This bond has matured.' : ''}</div>
          )}
          {past.length > 0 && (
            <>
              <h3 className="bs-h2">Past payouts</h3>
              <div className="up-list">
                {past
                  .slice()
                  .reverse()
                  .map((e) => (
                    <PayRow key={e.key} e={e} onOpen={setOpen} />
                  ))}
              </div>
            </>
          )}
          <p className="bs-note">Amounts are before TDS. Interest is paid to the holder on the record date.</p>
        </aside>
      </div>
      {act?.kind === 'menu' && (
        <Sheet onClose={() => setAct(null)} label="Transaction">
          <h3 className="h-card">{act.lot.investedOn ? `Invested on ${formatDateNumeric(act.lot.investedOn)}` : 'Investment'}</h3>
          <p className="p small muted">
            {act.lot.units} units{act.lot.investedAmount ? ` · ${inr(act.lot.investedAmount)}` : ''}
            {act.lot.purchaseYield != null ? ` · @${pct(act.lot.purchaseYield)}` : ''}
          </p>
          <button className="btn btn-outline btn-block" onClick={() => setAct({ kind: 'edit', lot: act.lot })} data-track="bond_txn_edit">
            <Icon name="pencil-line" size={18} /> Edit details
          </button>
          <button className="btn btn-outline btn-block btn-danger-text" onClick={() => setAct({ kind: 'remove', lot: act.lot })} data-track="bond_txn_remove">
            <Icon name="delete-bin-line" size={18} /> {lots.length > 1 ? 'Remove this purchase' : 'Remove bond'}
          </button>
        </Sheet>
      )}
      {act?.kind === 'edit' && (
        <InvestmentSheet
          isin={h.isin}
          title="Edit details"
          initial={{ units: act.lot.units, acquiredOn: act.lot.investedOn ?? undefined, investedAmount: act.lot.investedAmount ?? undefined, purchaseYield: act.lot.purchaseYield ?? undefined }}
          today={today}
          onClose={() => setAct(null)}
          onSave={async (v) => {
            await api.setInvestment(act.lot.id, v);
            setAct(null);
            toast('Details updated');
            refresh();
          }}
        />
      )}
      {(act?.kind === 'remove' || act?.kind === 'removeAll') && (
        <Confirm
          title={act.kind === 'remove' && lots.length > 1 ? 'Remove this purchase?' : 'Remove bond?'}
          body={
            act.kind === 'remove' && lots.length > 1
              ? 'This purchase will be removed from this bond.'
              : lots.length > 1
                ? `This bond and its ${lots.length} purchases will be removed from your holdings.`
                : 'This bond will be removed from your holdings.'
          }
          confirm="Yes, remove"
          busy={busy}
          track="bond_remove"
          onClose={() => setAct(null)}
          onConfirm={async () => {
            const gone = act.kind === 'remove' ? [act.lot.id] : lots.map((x) => x.id);
            setBusy(true);
            try {
              for (const x of gone) await api.removeHolding(x);
            } finally {
              setBusy(false);
            }
            const left = lots.filter((x) => !gone.includes(x.id));
            setAct(null);
            toast(left.length ? 'Purchase removed' : 'Bond removed');
            refresh();
            // Stay on this bond while it has purchases left.
            go(left.length ? { name: 'bond', id: h.isin } : { name: 'external' });
          }}
        />
      )}
      {open && <PayoutSheet date={open} events={events.filter((e) => e.date === open)} onClose={() => setOpen(null)} onChanged={pays.reload} />}
    </>
  );
}

/** Payouts of several purchases on one date as one row (amounts added; status of the first). */
function dateRow(es: Payout[]): Payout {
  const add = (k: 'amount' | 'interest' | 'principal') => Math.round(es.reduce((a, e) => a + e[k], 0) * 100) / 100;
  return { ...es[0], amount: add('amount'), interest: add('interest'), principal: add('principal') };
}

function PayRow({ e, onOpen }: { e: Payout; onOpen: (d: string) => void }) {
  return (
    <button className="up-row" onClick={() => onOpen(e.date)}>
      <span className="d">{formatDate(e.date)}</span>
      <span className="k">{e.principal > 0 ? (e.interest > 0 ? 'Interest + Principal' : 'Principal') : 'Interest'}</span>
      {e.status !== 'upcoming' && <StatusBadge status={e.status} />}
      <span className="a">{inr(e.amount)}</span>
    </button>
  );
}
