import type { ReactNode } from 'react';

/** Bottom sheet modal. `onClose` null = must be resolved from inside. */
export function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string | undefined; onClose: (() => void) | null; children: ReactNode }) {
  return (
    <div className="sheet-wrap" onClick={() => onClose?.()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <div className="sheet-sub">{subtitle}</div>}
          </div>
          {onClose && (
            <button className="sheet-x" onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
