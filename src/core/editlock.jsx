import React from 'react';

/* Saved details stay locked until the person taps Edit, so a stray tap cannot change or clear them.
   Use: const L = useEditLock(isAlreadySaved); fields get disabled={L.locked}; put <EditBar L={L} onSave={...} /> where the Save button was. */
export function useEditLock(saved) {
  const [editing, setEditing] = React.useState(false);
  const locked = !!saved && !editing;
  return { locked, editing, edit: () => setEditing(true), done: () => setEditing(false) };
}
export function EditBar({ L, onSave, onCancel, saveLabel = 'Save', disabled, testId = 'save', className = 'btn pri' }) {
  if (L.locked) return <button type="button" className="btn sec" data-testid={testId + '-edit'} onClick={L.edit}>Edit</button>;
  return <div className="row" style={{ gap: 8 }}>
    <button type="button" className={className} style={{ flex: 1 }} data-testid={testId} disabled={disabled} onClick={onSave}>{saveLabel}</button>
    {L.editing && <button type="button" className="btn sec" style={{ width: 'auto' }} data-testid={testId + '-cancel'} onClick={() => { L.done(); onCancel && onCancel(); }}>Cancel</button>}
  </div>;
}
/* Wrap a form's fields: every input, select and button inside is disabled while locked. */
export const LockFields = ({ L, children, style }) => <fieldset disabled={L.locked} data-locked={L.locked ? '1' : '0'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, opacity: L.locked ? 0.85 : 1, ...style }}>{children}</fieldset>;
