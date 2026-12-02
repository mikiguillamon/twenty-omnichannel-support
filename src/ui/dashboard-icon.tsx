const paths = {
  undo: 'M8 5 3 10l5 5M3 10h10a5 5 0 0 1 0 10h-3',
  redo: 'm16 5 5 5-5 5m5-5H11a5 5 0 0 0 0 10h3',
  edit: 'M13 6 18 11M5 19l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L10 18l-5 1Z',
  resize: 'M19 6 6 19m13-7-7 7m7-1-1 1',
  grip: 'M9 5h.02M15 5h.02M9 12h.02M15 12h.02M9 19h.02M15 19h.02',
};
export function DashboardIcon({name}: {name: keyof typeof paths}){
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
    strokeWidth={name==='grip'?3:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}
