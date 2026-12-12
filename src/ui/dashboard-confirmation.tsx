import { t } from 'twenty-sdk/front-component';
import { useEffect, useId, useRef, type CSSProperties } from 'react';

type Props = {
  title: string; description: string; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void;
  styles: {card: CSSProperties; btn: CSSProperties; primary: CSSProperties; muted: string};
};

export function DashboardConfirmation({title,description,confirmLabel,cancelLabel=t('Cancel'),onConfirm,onCancel,styles}:Props) {
  const titleId=useId(), descriptionId=useId();
  const cancelButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{cancelButton.current?.focus?.();},[]);
  return <section role="dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    className="omni-dashboard__panel" style={styles.card}
    onKeyDown={event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onCancel();}
    }}>
    <h2 id={titleId} style={{fontSize:16,margin:0}}>{title}</h2>
    <p id={descriptionId} style={{color:styles.muted,fontSize:13,lineHeight:1.55,margin:0}}>{description}</p>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button ref={cancelButton} type="button" style={styles.btn} onClick={onCancel}>{cancelLabel}</button>
      <button type="button" style={styles.primary} onClick={onConfirm}>{confirmLabel}</button>
    </div>
  </section>;
}
