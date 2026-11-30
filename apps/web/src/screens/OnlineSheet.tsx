import { useEffect, useState, type ClipboardEvent } from 'react';
import { TEMPLATE_COLUMNS, templateFromGrid, type TemplateMerge, type TemplateProblem, type TemplateRow } from '@eh/core';
import { useApp } from '../app';
import { Icon } from '../ui';

/** Most rows the sheet takes, the same as a template upload. */
const MAX_ROWS = 200;
const COLS = TEMPLATE_COLUMNS.length;
const blank = () => Array.from({ length: COLS }, () => '');
const isBlank = (r: string[]) => r.every((c) => !c.trim());

/**
 * "Fill in online": the holdings template as a sheet on the page, for people without Excel.
 * They type, or paste rows copied from Google Sheets, Numbers or any spreadsheet (tab-separated),
 * then Review bonds checks the rows exactly like an uploaded template.
 */
export function OnlineSheet({
  today,
  onReview,
  onClose,
}: {
  today: string;
  onReview: (parsed: { rows: TemplateRow[]; problems: TemplateProblem[]; merged: TemplateMerge[] }) => void;
  onClose: () => void;
}) {
  const { setUnsaved } = useApp();
  const [grid, setGrid] = useState<string[][]>(() => Array.from({ length: 5 }, blank));
  const [err, setErr] = useState<string | null>(null);
  const dirty = grid.some((r) => !isBlank(r));
  useEffect(() => setUnsaved('sheet', dirty), [dirty, setUnsaved]);
  useEffect(() => () => setUnsaved('sheet', false), [setUnsaved]);

  const set = (r: number, c: number, v: string) => (setErr(null), setGrid(grid.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row))));

  // Pasting several cells (tabs / new lines) fills the sheet from that cell; a header row is skipped.
  const paste = (r: number, c: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    let rows = text.replace(/\r/g, '').split('\n').map((l) => l.split('\t'));
    while (rows.length && isBlank(rows[rows.length - 1])) rows.pop();
    if (rows[0]?.[0]?.trim().toUpperCase() === 'ISIN') rows = rows.slice(1);
    const next = grid.map((row) => [...row]);
    rows.slice(0, MAX_ROWS - r).forEach((cells, i) => {
      while (next.length <= r + i) next.push(blank());
      cells.slice(0, COLS - c).forEach((v, j) => (next[r + i][c + j] = v.trim()));
    });
    setErr(null);
    setGrid(next);
  };

  const review = () => {
    // Blank rows are skipped; row numbers in messages are the sheet's own (1 = first row).
    const used = grid.map((cells, i) => ({ cells, n: i + 1 })).filter((x) => !isBlank(x.cells));
    if (!used.length) return setErr('Please add at least one bond to the sheet.');
    const parsed = templateFromGrid([TEMPLATE_COLUMNS.map((c) => c.header), ...used.map((x) => x.cells)], today);
    const sheetRow = (fileRow: number) => used[fileRow - 2]?.n ?? fileRow;
    onReview({
      rows: parsed.rows.map((x) => ({ ...x, row: sheetRow(x.row) })),
      problems: parsed.problems.map((p) => ({ ...p, row: p.row > 1 ? sheetRow(p.row) : p.row })),
      merged: parsed.merged.map((m) => ({ ...m, rows: m.rows.map(sheetRow) })),
    });
  };

  return (
    <section className="bs-card os-card" aria-labelledby="os-h">
      <div className="os-head">
        <span>
          <h2 id="os-h" className="h-card">
            Fill in online
          </h2>
          <p>No Excel needed. Type your bonds here, or copy rows from Google Sheets or any spreadsheet and paste them into the first cell.</p>
        </span>
        <button className="icon-btn" aria-label="Close the sheet" onClick={onClose} data-track="sheet_close">
          <Icon name="close-line" size={18} />
        </button>
      </div>
      <div className="os-scroll">
        <table className="os-grid">
          <thead>
            <tr>
              <th aria-label="Row" />
              {TEMPLATE_COLUMNS.map((c) => (
                <th key={c.key} scope="col">
                  {c.header}
                </th>
              ))}
              <th aria-label="Remove row" />
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                <td className="os-n">{r + 1}</td>
                {row.map((v, c) => (
                  <td key={c}>
                    <input
                      className="os-in"
                      aria-label={`${TEMPLATE_COLUMNS[c].header}, row ${r + 1}`}
                      placeholder={r === 0 ? (TEMPLATE_COLUMNS[c].key === 'investedOn' ? 'dd/mm/yyyy' : TEMPLATE_COLUMNS[c].example) : ''}
                      inputMode={['units', 'invested', 'yield'].includes(TEMPLATE_COLUMNS[c].key) ? 'decimal' : undefined}
                      value={v}
                      onChange={(e) => set(r, c, TEMPLATE_COLUMNS[c].key === 'isin' ? e.target.value.toUpperCase().replace(/\s/g, '') : e.target.value)}
                      onPaste={paste(r, c)}
                    />
                  </td>
                ))}
                <td>
                  {grid.length > 1 && (
                    <button className="icon-btn" aria-label={`Remove row ${r + 1}`} onClick={() => setGrid(grid.filter((_, i) => i !== r))} data-track="sheet_remove_row">
                      <Icon name="close-line" size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="os-actions">
        <button type="button" className="mf-another" disabled={grid.length >= MAX_ROWS} onClick={() => setGrid([...grid, blank()])} data-track="sheet_add_row">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2z" fill="currentColor" />
          </svg>
          Add row
        </button>
        <button type="button" className="btn btn-primary os-review" onClick={review} data-track="sheet_review">
          Review bonds
        </button>
      </div>
      {err && (
        <span className="field-err" role="alert">
          {err}
        </span>
      )}
    </section>
  );
}
