/** Native identifiers already declared by the app's object manifest.
 * The SVG paths are local approximations for previews, not external assets. */
export const NAVIGATION_ICONS=[
  {id:'IconLayoutDashboard',label:'Dashboard',path:'M3 3h7v7H3z M14 3h7v11h-7z M3 14h7v7H3z M14 18h7v3h-7z'},
  {id:'IconActivity',label:'Actividad',path:'M3 12h4l3-7 4 14 3-7h4'},
  {id:'IconGauge',label:'Rendimiento',path:'M4 19a10 10 0 1 1 16 0 M12 13l5-5 M4 19h16'},
  {id:'IconInbox',label:'Bandeja',path:'M4 4h16l2 11v5H2v-5z M2 15h6l2 3h4l2-3h6'},
  {id:'IconMessages',label:'Conversaciones',path:'M3 3h15v11H8l-5 4z M8 18h9l5 4V8h-4'},
  {id:'IconMail',label:'Correo',path:'M3 5h18v14H3z M3 5l9 8 9-8'},
  {id:'IconPhone',label:'Teléfono',path:'M5 3l4 4-2 4a15 15 0 0 0 6 6l4-2 4 4-2 2C10 22 2 14 3 5z'},
  {id:'IconUser',label:'Personas',path:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a8 8 0 0 1 16 0v2z'},
  {id:'IconCalendar',label:'Calendario',path:'M3 5h18v16H3z M3 10h18 M8 2v6 M16 2v6 M8 14h2 M14 14h2 M8 18h2'},
  {id:'IconClock',label:'Tiempo',path:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 5v7l5 3'},
  {id:'IconStar',label:'Satisfacción',path:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'},
  {id:'IconClipboardCheck',label:'Evaluaciones',path:'M8 4H4v18h16V4h-4 M8 2h8v5H8z M7 14l3 3 7-7'},
  {id:'IconBook',label:'Conocimiento',path:'M12 5C8 2 4 2 2 3v17c4-2 7-1 10 1 3-2 6-3 10-1V3c-3-1-6-1-10 2z M12 5v16'},
  {id:'IconHelp',label:'Ayuda',path:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 8a3 3 0 1 1 4 3c-1 1-1 2-1 3 M12 17v.1'},
  {id:'IconRobot',label:'Automatización',path:'M4 8h16v13H4z M12 8V3 M9 3h6 M8 13h1 M15 13h1 M8 17h8 M1 12v5 M23 12v5'},
  {id:'IconPlug',label:'Integraciones',path:'M8 2v6 M16 2v6 M5 8h14v4a7 7 0 0 1-7 7v3 M12 19a7 7 0 0 1-7-7z'},
  {id:'IconTags',label:'Etiquetas',path:'M3 3h9l9 9-9 9-9-9z M7 7h.1 M17 3l5 5'},
  {id:'IconCircleCheck',label:'Completado',path:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7 12l3 3 7-7'},
  {id:'IconAlertTriangle',label:'Incidencias',path:'M12 3L2 21h20z M12 9v5 M12 17v.1'},
  {id:'IconFileText',label:'Informes',path:'M5 2h9l5 5v15H5z M14 2v6h5 M8 12h8 M8 16h8'},
  {id:'IconSettings',label:'Configuración',path:'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'},
  {id:'IconLink',label:'Enlaces',path:'M10 7l3-3a5 5 0 0 1 7 7l-3 3 M14 17l-3 3a5 5 0 0 1-7-7l3-3 M8 16l8-8'},
  {id:'IconShieldCheck',label:'Seguridad',path:'M12 2l9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6z M8 12l3 3 5-6'},
] as const;
export type NavigationIcon=typeof NAVIGATION_ICONS[number]['id'];
export const DEFAULT_NAVIGATION_ICON:NavigationIcon='IconLayoutDashboard';
export function validateNavigationIcon(icon:string):NavigationIcon{
  if(!NAVIGATION_ICONS.some(item=>item.id===icon))throw Error('INVALID_ICON');
  return icon as NavigationIcon;
}
