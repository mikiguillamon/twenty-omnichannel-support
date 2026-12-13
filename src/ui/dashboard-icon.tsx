const paths = {
  arrange: 'M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z',
  down: 'm6 9 6 6 6-6',
  back: 'M20 12H4m7-7-7 7 7 7',
  add: 'M12 5v14M5 12h14',
  refresh: 'M20 5v6h-6m6 0a8 8 0 1 0-1.6 6',
  compare: 'M3 8h17l-4-4m5 12H4l4 4',
  undo: 'M8 5 3 10l5 5M3 10h10a5 5 0 0 1 0 10h-3',
  redo: 'm16 5 5 5-5 5m5-5H11a5 5 0 0 0 0 10h3',
  edit: 'M13 6 18 11M5 19l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L10 18l-5 1Z',
  resize: 'M19 6 6 19m13-7-7 7m7-1-1 1',
  filter: 'M4 5h16l-6 7v6l-4 2v-8Z',
  rise: 'm6 15 6-6 6 6',
  fall: 'm6 9 6 6 6-6',
  calendar: 'M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm2-3v6m10-6v6M3 11h18',
  grip: 'M9 5h.02M15 5h.02M9 12h.02M15 12h.02M9 19h.02M15 19h.02',
};
export function DashboardIcon({name}: {name: keyof typeof paths}){
  return <svg className={name==='rise'||name==='fall'?undefined:'omni-dashboard__icon'} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
    strokeWidth={name==='grip'?3:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}
