import { useEffect, useRef, useState } from 'react';
import { formatDateNumeric, ISSUER_NAME_MAX, isValidIsin, TEMPLATE_COLUMNS, templateFromGrid, todayIST, type TemplateKey } from '@eh/core';
import { useApp } from '../app';
import { ModalArt, Sheet } from '../ui';
import { TERMS_URL } from './AddFlow';

/**
 * "+ Add holdings" anywhere on the page opens this pop-up: Add manually (a form, like Edit details) or
 * Upload holdings (the Add holdings page: template upload, or send a file in any format).
 */
export function AddChooser({ onManual, onUpload, onClose }: { onManual: () => void; onUpload: () => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label="Add external holdings">
      <div className="modal-head">
        <ModalArt kind="upload" />
        <h3 className="modal-title">Add external holdings</h3>
        <p className="modal-text">Track the bonds you hold on other platforms. Upload your holdings in one go, or add bonds one at a time.</p>
      </div>
      <div className="modal-actions">
        <button className="btn btn-outline" onClick={onManual} data-track="add_popup_manual">
          Enter details
        </button>
        <button className="btn btn-primary" onClick={onUpload} data-track="add_popup_upload">
          Upload a file
        </button>
      </div>
      <div className="add-foot">
        <span className="add-note">Use our Excel template, or share your own file · Max. 4 MB</span>
      </div>
    </Sheet>
  );
}

/** Add one bond by hand in a pop-up (no T&C here; the Add holdings page asks for it). */
export function ManualAdd({ onClose }: { onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label="Add manually">
      <h3 className="h-card">Add manually</h3>
      <ManualForm onClose={onClose} />
    </Sheet>
  );
}

/** The T&C checkbox (checkbox icon from the design team). */
export function TermsCheck({ checked, onChange, track }: { checked: boolean; onChange: (b: boolean) => void; track?: string }) {
  return (
    <label className="tnc" data-track={track}>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="tnc-box" aria-hidden="true">
        {checked ? (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M16.25 2.5H3.75C3.41848 2.5 3.10054 2.6317 2.86612 2.86612C2.6317 3.10054 2.5 3.41848 2.5 3.75V16.25C2.5 16.5815 2.6317 16.8995 2.86612 17.1339C3.10054 17.3683 3.41848 17.5 3.75 17.5H16.25C16.5815 17.5 16.8995 17.3683 17.1339 17.1339C17.3683 16.8995 17.5 16.5815 17.5 16.25V3.75C17.5 3.41848 17.3683 3.10054 17.1339 2.86612C16.8995 2.6317 16.5815 2.5 16.25 2.5ZM13.5672 8.56719L9.19219 12.9422C9.13414 13.0003 9.06521 13.0464 8.98934 13.0779C8.91346 13.1093 8.83213 13.1255 8.75 13.1255C8.66787 13.1255 8.58654 13.1093 8.51066 13.0779C8.43479 13.0464 8.36586 13.0003 8.30781 12.9422L6.43281 11.0672C6.31554 10.9499 6.24965 10.7909 6.24965 10.625C6.24965 10.4591 6.31554 10.3001 6.43281 10.1828C6.55009 10.0655 6.70915 9.99965 6.875 9.99965C7.04085 9.99965 7.19991 10.0655 7.31719 10.1828L8.75 11.6164L12.6828 7.68281C12.7409 7.62474 12.8098 7.57868 12.8857 7.54725C12.9616 7.51583 13.0429 7.49965 13.125 7.49965C13.2071 7.49965 13.2884 7.51583 13.3643 7.54725C13.4402 7.57868 13.5091 7.62474 13.5672 7.68281C13.6253 7.74088 13.6713 7.80982 13.7027 7.88569C13.7342 7.96156 13.7503 8.04288 13.7503 8.125C13.7503 8.20712 13.7342 8.28844 13.7027 8.36431C13.6713 8.44018 13.6253 8.50912 13.5672 8.56719Z" fill="#1D4ED8" />
          </svg>
        ) : (
          <span className="tnc-empty" />
        )}
      </span>
      <span>
        I have read and accept the{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">
          Terms &amp; Conditions
        </a>{' '}
        and authorise BondScanner to store my holdings details.
      </span>
    </label>
  );
}

/**
 * Add bonds by hand: same fields and checks as the template; saved to the user's holdings.
 * Used in the pop-up (one bond, Cancel / Add bond) and on the Add holdings page (page: labels on the left, T&C required),
 * where "+ Add another bond" adds more bonds so several can be saved at once.
 */
export type BondValues = { isin: string; issuer: string; on: string; yld: string; units: string; amount: string };
export type FieldErrors = Partial<Record<TemplateKey, string>>;
export const EMPTY: BondValues = { isin: '', issuer: '', on: '', yld: '', units: '', amount: '' };
/** Most bonds in one go by hand; more than this is easier with the template. */
export const MANUAL_MAX = 20;
export const FIELD: Record<keyof BondValues, TemplateKey> = { isin: 'isin', issuer: 'issuer', on: 'investedOn', yld: 'yield', units: 'units', amount: 'invested' };
/** One bond's values as a template row (ISIN, Issuer name, Units, Investment amount, Date dd/mm/yyyy, Yield). */
export const bondGrid = (v: BondValues) => [v.isin.trim(), v.issuer, v.units, v.amount.replace(/,/g, ''), v.on ? formatDateNumeric(v.on) : '', v.yld];
/** Checks every field of one bond (not just the first wrong one): a field that fails is swapped for a valid example and checked again. */
export function checkBond(v: BondValues, today: string): FieldErrors {
  const vals = bondGrid(v);
  const out: FieldErrors = {};
  for (let i = 0; i < TEMPLATE_COLUMNS.length; i++) {
    const p = templateFromGrid([TEMPLATE_COLUMNS.map((c) => c.header), vals], today).problems[0];
    if (!p?.field) break;
    out[p.field] = p.message;
    const ix = TEMPLATE_COLUMNS.findIndex((c) => c.key === p.field);
    vals[ix] = p.field === 'investedOn' ? formatDateNumeric(today) : TEMPLATE_COLUMNS[ix].example;
  }
  return out;
}

export function ManualForm({ onClose, page }: { onClose?: () => void; page?: boolean }) {
  const { api, demo, toast, refresh, go, setUnsaved } = useApp();
  const today = demo?.today ?? todayIST();
  const [list, setList] = useState<BondValues[]>([EMPTY]);
  // Typed but not saved: leaving the Add holdings page asks first.
  const dirty = list.some((v) => Object.values(v).some((x) => x.trim()));
  useEffect(() => {
    if (page) setUnsaved('manual', dirty);
  }, [page, dirty, setUnsaved]);
  useEffect(() => () => setUnsaved('manual', false), [setUnsaved]);
  const [fes, setFes] = useState<FieldErrors[]>([{}]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const many = list.length > 1;

  const grid = bondGrid;
  const check = (v: BondValues) => checkBond(v, today);

  const update = (i: number, k: keyof BondValues, value: string) => {
    setErr(null);
    setFes(fes.map((f, j) => (j === i ? { ...f, [FIELD[k]]: undefined } : f)));
    setList(list.map((v, j) => (j === i ? { ...v, [k]: value } : v)));
  };
  const addAnother = () => {
    if (list.length >= MANUAL_MAX) return;
    setList([...list, EMPTY]);
    setFes([...fes, {}]);
    // Focus the new bond's ISIN once it is on screen.
    setTimeout(() => document.getElementById(`ma-isin-${list.length}`)?.focus(), 0);
  };
  const remove = (i: number) => {
    setList(list.filter((_, j) => j !== i));
    setFes(fes.filter((_, j) => j !== i));
  };

  // Set at once (not on the next render like busy), so a fast double-click or double-tap cannot save the bonds twice.
  const saving = useRef(false);
  const save = async () => {
    if (saving.current) return;
    setErr(null);
    const errs = list.map(check);
    setFes(errs);
    const bad = errs.findIndex((e) => Object.keys(e).length);
    if (bad >= 0) {
      document.getElementById(`ma-isin-${bad}`)?.closest('.mf-bond')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (page && !agree) return setErr('Please accept the Terms & Conditions to continue.');
    // All bonds parsed together, like a file: the same ISIN and date entered twice are combined.
    const rows = templateFromGrid([TEMPLATE_COLUMNS.map((c) => c.header), ...list.map(grid)], today).rows;
    saving.current = true;
    setBusy(true);
    try {
      // The same bond (ISIN) bought again is added as another purchase of it; no replace prompt.
      await api.consent();
      const draft = await api.manual(rows.map((r) => ({ isin: r.isin, nameHint: r.issuerName || undefined, units: r.units, investedAmount: r.investedAmount, acquiredOn: r.acquiredOn, purchaseYield: r.purchaseYield })));
      await api.commit(draft.importId, {
        rows: rows.map((r) => ({
          isin: r.isin,
          units: r.units,
          investedAmount: r.investedAmount,
          acquiredOn: r.acquiredOn,
          purchaseYield: r.purchaseYield,
          issuerName: r.issuerName || undefined,
          notify: draft.rows.find((d) => d.isin === r.isin)?.status === 'awaiting' || undefined,
        })),
        mode: 'append',
        ownership: { kind: 'self' },
      });
      const n = rows.length;
      toast(n === 1 ? 'Holding added' : `${n} bonds added`);
      // Saved: nothing on the Add holdings page is unsaved any more (a file loaded on the Upload side is left behind on purpose).
      setUnsaved('manual', false);
      setUnsaved('upload', false);
      refresh();
      onClose?.();
      go({ name: 'external' });
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const label = busy ? 'Saving…' : many ? `Add ${list.length} bonds` : 'Add bond';

  return (
    <div className={`mf ${page ? 'mf-page' : ''}`}>
      {list.map((v, i) => (
        <BondFields key={i} i={i} v={v} fe={fes[i] ?? {}} today={today} many={many} onChange={(k, value) => update(i, k, value)} onError={(k, m) => setFes(fes.map((f, j) => (j === i ? { ...f, [k]: m } : f)))} onRemove={() => remove(i)} />
      ))}
      {page && (
        <div className="mf-more">
          {list.length < MANUAL_MAX ? (
            <button type="button" className="mf-another" onClick={addAnother} data-track="manual_add_another">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2z" fill="currentColor" />
              </svg>
              Add another bond
            </button>
          ) : (
            <span className="mf-limit">You can add up to {MANUAL_MAX} bonds at a time. For more, please upload a file.</span>
          )}
        </div>
      )}
      {page && <TermsCheck checked={agree} onChange={(b) => (setAgree(b), setErr(null))} track="manual_tnc" />}
      {err && (
        <span className="field-err" role="alert">
          {err}
        </span>
      )}
      {page ? (
        <div className="mf-actions">
          <button className="btn btn-primary mf-add" onClick={() => save()} disabled={busy || !agree} data-track="manual_add_bond_page">
            {label}
          </button>
        </div>
      ) : (
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onClose} disabled={busy} data-track="manual_cancel">
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => save()} disabled={busy} data-track="manual_add_bond">
            {label}
          </button>
        </div>
      )}
    </div>
  );
}

/** One bond's six fields; with more than one bond, a "Bond N" title and Remove. */
/**
 * Number fields take numbers only: letters and other characters are dropped as they are typed or pasted.
 * Units: whole numbers. Investment amount: up to 2 decimals (commas in a pasted "1,00,000" are dropped). Yield: up to 2 decimals.
 */
export function numbersOnly(k: keyof BondValues, raw: string): string {
  if (k === 'units') return raw.replace(/\D/g, '').slice(0, 9);
  if (k !== 'amount' && k !== 'yld') return raw;
  const [int, ...rest] = raw.replace(/[^\d.]/g, '').split('.');
  const dec = rest.join('').slice(0, 2);
  return int.slice(0, k === 'yld' ? 3 : 12) + (rest.length ? `.${dec}` : '');
}

export function BondFields({
  i,
  v,
  fe,
  today,
  many,
  onChange,
  onError,
  onRemove,
}: {
  i: number;
  v: BondValues;
  fe: FieldErrors;
  today: string;
  many: boolean;
  onChange: (k: keyof BondValues, value: string) => void;
  onError: (k: TemplateKey, message: string) => void;
  onRemove: () => void;
}) {
  const id = (f: string) => `ma-${f}-${i}`;
  const cls = (k: TemplateKey) => `input ${fe[k] ? 'err' : ''}`;
  const msg = (k: TemplateKey) =>
    fe[k] ? (
      <span className="field-err" role="alert">
        {fe[k]}
      </span>
    ) : null;
  const set = (k: keyof BondValues) => (e: React.ChangeEvent<HTMLInputElement>) => onChange(k, numbersOnly(k, e.target.value));
  return (
    <div className={`mf-bond ${many ? 'many' : ''}`} role={many ? 'group' : undefined} aria-label={many ? `Bond ${i + 1}` : undefined}>
      {many && (
        <div className="mf-bond-head">
          <b>Bond {i + 1}</b>
          <button type="button" className="link-btn" onClick={onRemove} data-track="manual_remove_bond">
            Remove
          </button>
        </div>
      )}
      <div className="mf-grid">
        <div className="field">
          <label htmlFor={id('isin')}>
            ISIN<span className="req" aria-hidden="true">*</span>
          </label>
          <div className="mf-in">
            <input
              id={id('isin')}
              className={cls('isin')}
              aria-invalid={!!fe.isin}
              aria-required="true"
              placeholder="E.g. INE583D08081"
              autoComplete="off"
              maxLength={12}
              value={v.isin}
              onChange={(e) => onChange('isin', e.target.value.toUpperCase().replace(/\s/g, ''))}
              onBlur={() => v.isin && !isValidIsin(v.isin) && onError('isin', 'Please enter a valid ISIN')}
            />
            {msg('isin')}
          </div>
        </div>
        <div className="field">
          <label htmlFor={id('iss')}>Issuer name</label>
          <div className="mf-in">
            <input id={id('iss')} className={cls('issuer')} aria-invalid={!!fe.issuer} placeholder="Optional, e.g. UGRO Capital" autoComplete="off" maxLength={ISSUER_NAME_MAX} value={v.issuer} onChange={set('issuer')} />
            {msg('issuer')}
          </div>
        </div>
        <div className="field">
          <label htmlFor={id('units')}>
            Units<span className="req" aria-hidden="true">*</span>
          </label>
          <div className="mf-in">
            <input id={id('units')} className={cls('units')} aria-invalid={!!fe.units} aria-required="true" inputMode="numeric" placeholder="Enter number of units" value={v.units} onChange={set('units')} />
            {msg('units')}
          </div>
        </div>
        <div className="field">
          <label htmlFor={id('amt')}>
            Investment amount<span className="req" aria-hidden="true">*</span>
          </label>
          <div className="mf-in">
            <span className="adorn">
              <span className="adorn-pre" aria-hidden="true">
                ₹
              </span>
              <input id={id('amt')} className={cls('invested')} aria-invalid={!!fe.invested} aria-required="true" inputMode="decimal" placeholder="Enter amount" value={v.amount} onChange={set('amount')} />
            </span>
            {msg('invested')}
          </div>
        </div>
        <div className="field">
          <label htmlFor={id('on')}>
            Date of investment<span className="req" aria-hidden="true">*</span>
          </label>
          <div className="mf-in">
            <input id={id('on')} className={cls('investedOn')} aria-invalid={!!fe.investedOn} aria-required="true" type="date" max={today} value={v.on} onChange={set('on')} />
            {msg('investedOn')}
          </div>
        </div>
        <div className="field">
          <label htmlFor={id('yld')}>
            Yield<span className="req" aria-hidden="true">*</span>
          </label>
          <div className="mf-in">
            <span className="adorn">
              <input id={id('yld')} className={cls('yield')} aria-invalid={!!fe.yield} aria-required="true" inputMode="decimal" placeholder="E.g. 10.5" value={v.yld} onChange={set('yld')} />
              <span className="adorn-post" aria-hidden="true">
                %
              </span>
            </span>
            {msg('yield')}
          </div>
        </div>
      </div>
    </div>
  );
}
