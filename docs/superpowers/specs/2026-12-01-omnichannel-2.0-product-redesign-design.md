# Omnichannel 2.0 — Rediseño de producto

Estado: propuesta técnica y UX, no implementación. Base revisada: main, 081861a2cdd2d287ed519c789e986bbcb096d8d9 (1.7.0), SDK y cliente Twenty 2.50.0, React 19. CI y publicación de esa revisión completados correctamente; no equivale a una validación visual o de permisos de esta propuesta.

## 1. Propósito y límites

Un administrador configura dashboards y accesos para equipos de un workspace; un miembro de ese workspace consulta resultados, filtra y explora registros que tiene permiso para leer, sin administrar el producto. La bandeja de conversaciones y FAQs continúan siendo herramientas de trabajo, con permisos y acciones propios, no superficies de administración por defecto.

- Separar visor, catálogo administrativo y editor; el visor publicado es el mismo componente que usa la previsualización.
- Convertir el editor en un entorno de composición de dashboards, con selección directa, cuadrícula real, inspector, biblioteca y operaciones reversibles.
- Mejorar gráficas y estilos sin cambiar las semánticas de métricas, filtros, agrupaciones, fechas o registros incompletos.
- Publicar, modificar y retirar accesos desde el dashboard y desde un gestor central; nombre e icono compatibles con Twenty.
- Unificar navegación, formularios, feedback, estados, accesibilidad y temas en todo el plugin.
- Reutilizar dashboards y plantillas entre workspaces mediante configuración portable, validación y mapeo de campos. Nunca exportar datos de negocio, tokens o secretos.
- No modificar Twenty Core, la imagen Docker, variables de la instancia, servidor, ni exigir un servicio externo; no subir automáticamente la versión requerida de Twenty. Mantener el manifiesto, identificadores universales y enlaces instalados.
- No ampliar permisos de ningún usuario ni modificar roles del cliente automáticamente. Los permisos efectivos de Twenty constituyen la frontera de seguridad.
- No lanzar una versión estable hasta que CI, instalación/actualización y matriz de permisos y visualización estén verificadas.

## 2. Evidencia del estado actual

La siguiente auditoría es estática; no se ha ejecutado la app en una sesión real Member/Admin durante esta revisión. La captura del solicitante corrobora los problemas de jerarquía, densidad y exceso de controles en la página de dashboard, no demuestra una vulnerabilidad de permisos.

| Severidad | Evidencia y ubicación | Impacto |
| --- | --- | --- |
| Bloqueante para 2.0 | src/front-components/support-overview.tsx (defineFrontComponent → Dashboards) y src/front-components/admin-center.tsx (AdminWorkspace → Dashboards). src/ui/dashboard-page.tsx: 97–173, 607–660. Botones Editar, Nuevo, Duplicar, Archivar, Importar y Copiar JSON se muestran sin comprobar capacidades del usuario. | Un miembro ve acciones ajenas a su trabajo; una operación puede fallar tarde. No se ha demostrado una escritura no autorizada; comprobar REST con rol Member. |
| Alta | dashboard-page.tsx: 194–207, 235–242. Carga todos los dashboards, selecciona el primero y solo cambia al solicitado si existe. dashboard-store.ts: loadDashboards también intenta consultar supportSettings. | Un enlace a un ID inexistente puede acabar mostrando otro panel, y el visor realiza una lectura administrativa innecesaria. |
| Alta | dashboard-page.tsx: 297–325, 677–735; dashboard-model.ts: moveDashboardWidget y resizeDashboardWidgetTo. Se reordena un array, gridColumn solo controla el span, altura es minHeight. Resize usa delta/72 y delta/48. onPointerLeave cancela. | No hay colocación bidimensional ni correspondencia consistente entre gesto y tamaño. El cambio del ancho del editor modifica la percepción de la cuadrícula. |
| Alta | dashboard-page.tsx: 97–752, widgetEditor, renderChart, manejo de importación y guardado, gestos y carga de datos. dashboard-analysis-editor.tsx: controles de consulta y apariencia. | Responsabilidades mezcladas, inspector incómodo y difícil de probar. El selector de tipo y fuente vive al final de la cuadrícula. |
| Alta | dashboard-visualization.tsx, dashboard-advanced-visualization.tsx, dashboard-chart-primitives.tsx. Columnas y barras HTML, donut CSS, SVG temporal. | La escala, densidad y leyendas necesitan una gramática visual común. Los datos se calculan correctamente según los límites documentados, pero la presentación no aprovecha el contexto. |
| Alta | dashboard-page.tsx: 635–646; dashboard-navigation-manager.tsx: 102–111, 183–200; dashboard-navigation.ts: publishDashboardLink admite icon pero el gestor no lo proporciona. | Se obliga a copiar/pegar un enlace interno, sin selección visual ni previsualización del icono. |
| Alta | dashboard-store.ts: exportDashboard/importDashboard esquema 2, normalización por nombres API; límite 45.000 caracteres. | El traslado a un workspace con esquema diferente no resuelve campos ausentes ni enlaces relativos a identificadores locales. |
| Alta | dashboard-page.tsx: 353–378. Guardar panel predeterminado ejecuta escrituras sucesivas para otros dashboards. | Una actualización parcial o dos administradores simultáneos pueden dejar estados inconsistentes. No asumir transacción/ETag sin soporte confirmado. |
| Media | admin-center.tsx: AdminWorkspace agrupa dashboards, FAQs, canales, políticas, n8n, accesos, catálogos; faq-manager-page.tsx (523 líneas), conversation-inbox-page.tsx (373), channel-setup-page.tsx y channel-policies-page.tsx usan patrones de UI distintos. | Deuda de composición y consistencia. La revisión visual específica de cada superficie aún requiere ejecución real. |
| Media | docs/DASHBOARD.md mezcla instrucciones de acceso manual, publicación administrada y referencias a ajustes antiguos. | El manual no refleja un único flujo. Actualizar con la versión que se implemente. |

Fortalezas a conservar: AdminFull ya comprueba APPLICATIONS mediante MetadataApiClient y falla cerrado; dashboardStore utiliza supportDashboards y migración no destructiva, enmascara copias archivadas; catálogo de dashboard-metadata.ts aplica objectPermissions/restrictedFields; REST y groupBy usan identidad delegada; los fallos 401/403 de agregación no elevan identidad; exploración temporal, límite local de 3.000, exportación CSV neutralizada y protección de procedencia de accesos. No reemplazar este trabajo por una reescritura indiscriminada.

## 3. Alternativas y decisión propuesta

A. Pulir el componente existente. Menos coste inicial, pero mantiene responsabilidades mezcladas y modelo de layout unidimensional. No satisface el objetivo.
B. Reconstruir las superficies de presentación y editor alrededor del motor y almacenamiento existentes. Extraer componentes y servicios, introducir layout versionado y un adaptador gráfico sin cambiar la identidad del plugin. Recomendación.
C. Incorporar un BI/editor externo o modificar el renderer de Twenty. Mayor amplitud de librerías, pero crea un servicio, autenticación e integración adicionales o rompe el requisito de no alterar Twenty. Fuera de alcance.

Decisiones propuestas, no aprobaciones atribuidas al solicitante: B; una sola vista de lectura incluso para Admin al abrir un acceso publicado; editor explícito desde Administración; sin impersonación de roles; cuadrícula de 12 columnas, layout determinista y presets de tema. Se mantienen los permisos por workspace y se comprueba la capacidad de agrupación/visibilidad nativa antes de ofrecer controles por equipo o usuario.

## 4. Experiencia del cliente y seguridad

Rutas: conservar la página Standalone existente y el query omniDashboard=<id>. Un enlace directo siempre abre ese dashboard en modo lectura; una referencia inexistente, archivada o inaccesible produce un estado de no disponible, nunca el primer dashboard. Resolver el identificador de layout real del workspace mediante findStandalonePageLayoutId(IDS.LAYOUT_SUPPORT_HOME), no desde la ruta de Administración.

Vista publicada: título, descripción opcional, período (si el administrador habilita cambios temporales), filtros autorizados de sesión, actualizar, contenido; tabla/CSV y drilldown solo cuando estén habilitados y sean seguros. Eliminar selector administrativo, Nuevo, Duplicar, Archivar, Editar, Importar, Copiar JSON, migración, publicación y controles de layout. Sin avisos de implementación, nombres API o configuración interna en el estado normal. Los errores técnicos se explican con una acción adecuada. Si no se solicita un dashboard concreto, un catálogo de lectura opcional puede mostrar únicamente dashboards disponibles al usuario; no confundir visibilidad de menú con autorización.

### Capacidades

| Capacidad | Member visor | Admin con permisos correspondientes | Vista previa |
| --- | --- | --- | --- |
| Leer definición y datos | supportDashboards READ y permisos de cada fuente/campo | Igual identidad delegada | Igual que la sesión actual |
| Cambiar período y filtros temporales | Sí, si se habilitan | Sí | Sí, aislados de borrador |
| Drilldown, CSV | Solo si configuración y permisos efectivos permiten | Igual | Igual |
| Crear, duplicar, guardar, archivar, exportar/importar configuración, migrar | No | APPLICATIONS para entrada admin y permisos de escritura/lectura requeridos de objetos; migración requiere acceso legacy | No |
| Crear/renombrar/cambiar icono/retirar accesos | No | APPLICATIONS para entrada admin, LAYOUTS y autorización metadata real | No |
| Modificar roles, acceder a secretos | No | Fuera de esta funcionalidad | No |

No usar solo el nombre del rol ni un booleano de la URL. Implementar un resolvedor de capacidades fail-closed con currentUser.currentUserWorkspace.permissionFlags y permisos efectivos de supportDashboards (verificar shape del SDK 2.50; metadata de objeto resuelve ID local). Las operaciones de escritura siguen usando REST delegado, no token de aplicación; proteger callbacks aun si se invocan por UI incorrecta. Twenty debe denegar POST/PATCH/DELETE a roles de solo lectura y mutaciones metadata sin LAYOUTS. La UI no es una frontera de seguridad.

La configuración está en supportDashboards, separado de supportSettings. Los roles del cliente deben tener solo lectura en ese objeto (también campos necesarios) y permisos de lectura en las fuentes que alimentan sus widgets; ningún acceso adicional a settings. La lista visible y los accesos del menú no implementan ACL por dashboard. Si el mismo rol puede leer todos los registros de supportDashboards vía API, puede leer sus definiciones; no introducir datos secretos en configJson. Compartir con equipos o miembros concretos únicamente si se demuestra que Twenty 2.50 impone la restricción a nivel de registro y API; no simular aislamiento ocultando botones, IDs o enlaces. Un cliente sin permiso sobre una métrica verá un estado de acceso restringido, no datos de Admin ni fallback privilegiado.

Preview: botón «Vista cliente» dentro de Studio. Renderiza el mismo DashboardViewer con borrador actual y sin handlers de administración, banner «Vista previa · sesión actual» fuera del área del cliente, controles para salir y comparar tamaños. No guarda ni publica. No presenta esta simulación visual como reproducción exacta de permisos de otro usuario. Un modo de verificación con una cuenta Member real y rol limitado es obligatorio; un selector de rol futuro solo si existe mecanismo oficial para delegar una sesión realmente autorizada. No almacenar credenciales ni elevar acceso.

## 5. Dashboard Studio

### Arquitectura de información

- Administración → Dashboards: catálogo con nombre, estado/fecha, acceso publicado/no publicado, búsqueda, filtro, duplicar, archivar/restaurar si resulta viable, crear desde plantilla, importar.
- Studio: cabecera compacta con nombre, estado de cambios, deshacer/rehacer, Vista cliente, Guardar y acción Publicar. El contenido ocupa el centro y el inspector a la derecha permanece accesible. Biblioteca lateral bajo demanda, no dos barras abiertas permanentemente.
- Vista cliente: página de lectura sin admin chrome. Conserva sidebar nativa de Twenty; no simular una aplicación independiente dentro de otra.
- Menú de Twenty: acción desde cada dashboard; preview de nombre/icono/ubicación, estado, gestionar acceso. El gestor general sigue disponible para otras páginas y vistas.

### Layout y gestos

Separar modelo de widget de coordenadas. Propuesta: propiedad opcional layoutVersion y layouts keyed por widget.id, con x,y,w,h enteros, 12 columnas, límites de altura/anchura por tipo; validar IDs únicos, coordenadas, colisiones y límites. No introducir nuevos campos de objeto sin necesidad. Legacy v2 se convierte de manera determinista a partir de orden, width y height; mantener IDs y claves de almacenamiento. Definir política de importación/exportación versionada (export v2 cuando puede representar sin pérdida; nuevo formato cuando incluye layout explícito; aceptar v2). La reversión a binarios antiguos no puede representar coordenadas nuevas; documentar y exportar respaldo antes de actualizar, no prometer downgrade sin pérdida.

Gestos: asa dedicada, umbral antes de iniciar, placeholder visible con posición válida, desplazamiento y snap basados en dimensiones observables por SDK; colisión y compactación calculadas como funciones puras. Arrastre no cambia las consultas; commit único al soltar, Escape/pointercancel cancela, salida del área no deja widgets a medias. Si el host no proporciona captura de puntero, medidas o coordenadas fiables, usar interacción basada en celdas/destinos y teclado, sin introducir dependencias DOM inseguras. Comprobar qué eventos/métodos soporta el SDK 2.50 en instancia de pruebas. Redimensionar con controles de tamaño y coordenadas como alternativa; nunca bloquear edición porque falle un gesto. Alineación, reordenación, ancho/alto, duplicación y borrado con undo. Layout estrecho refluye en orden lógico, sin solapes, con selector de ancho de preview claramente diferenciado de layout persistido.

Historial: reducer puro de acciones con estados committed, draft, pendingGesture, selectedWidget, history. Undo/redo por operación (un drag, no un registro por pointermove); avisar antes de salir si hay cambios; guardar explícitamente, estado Guardando/Error/Guardado y borrador intacto tras fallo. Comprobar revisión persistida antes de sobrescribir; si API ofrece compare-and-set/ETag, usarlo, en caso contrario detectar conflictos de forma best-effort y no prometer atomicidad. Evitar actualizaciones múltiples invisibles del panel predeterminado; reconciliar y reportar escrituras parciales.

Inspector contextual: Datos (objeto, métricas, dimensiones, filtros, período, cálculo), Visualización (tipo y asignación de series, ejes, orden, unidades, metas), Estilo (tema, encabezado, colores/leyenda, tipografía limitada, texto, enlaces) y Layout (tamaño, coordenadas). Selección directa al pulsar widget; búsqueda de campos y descripción de tipo; validación en contexto, no mostrar opciones incompatibles. Biblioteca con miniaturas declarativas, plantillas de KPIs, comparación, distribución, evolución y accesos. Permitir reemplazar visualización sin perder consulta si es compatible. Aplicar cambios en vivo al borrador, sin recalcular por movimiento o estilo.

## 6. Gráficos, métricas y sistema visual

La elección de una librería se decide con una prueba de compatibilidad real, no por una demo web. Twenty Front Components se ejecutan en Web Worker + Remote DOM parcial. Referencias:
- Twenty: https://github.com/twentyhq/twenty/blob/main/packages/twenty-docs/developers/extend/apps/layout/overview.mdx (documentación general actual; contrastar APIs en 2.50.0, no asumir que las de main están disponibles).
- D3 shape: https://d3js.org/d3-shape
- Apache ECharts: https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg/ y https://echarts.apache.org/handbook/en/how-to/cross-platform/server/
- visx responsive: https://github.com/airbnb/visx/tree/master/packages/visx-responsive

Propuesta: ChartAdapter con modelo semántico independiente de React y renderer. D3 modular (d3-scale, d3-shape, d3-array, dependencias estrictamente necesarias) para escalas, ticks, arcos y paths calculados sin DOM; React genera SVG/HTML permitidos por el host. Evaluar visx en módulos de SVG con dimensiones explícitas; no asumir que ResizeObserver, portales y localPoint funcionan. ECharts completo requiere DOM/Canvas para render interactivo incluso usando renderer svg; SSR devuelve SVG, no la interacción completa, y no justificar inyección HTML. No adoptar ECharts, Recharts, Gridstack, react-grid-layout ni dnd-kit completos sin prueba reproducible en 2.50.0. Si ningún módulo cumple, preservar renderer existente y mejorar su geometría, accesibilidad y presentación. Medir bundle y licencia, mantener lockfile reproducible y evitar CDN externos.

ChartAdapter debe aceptar métricas y series con valores numéricos/nulos, unidades, denominador, dominio, formato, etiquetas y callbacks de filtros/drilldown. El cálculo viene de dashboard-native-analytics/dashboard-analytics/dashboard-advanced-analytics; el renderer no consulta datos ni redefine agregaciones. Conservar ceros, valores negativos, valores faltantes, límites de cardinalidad y completitud, denominadores de arrays y mapeos de categorías exactos. Para escalas de valoración conocidas, por ejemplo 0–5, fijar dominio 0–5 si se configura esa escala; nunca truncar ejes de barras para exagerar diferencias. Evitar comparaciones en eje compartido de métricas con unidades incompatibles.

Catálogo objetivo: KPI con meta y comparación válida; barras horizontales/columnas con etiquetas directas; agrupadas/apiladas, apilado 100% si denominador válido; line/area y sparklines con huecos para nulos; donut para pocas categorías; ranking/lollipop, bullet/gauge para metas definidas, tabla con barras de celda y heatmap temporal si existen dimensiones compatibles. Distribución real, percentiles, boxplot y funnel solo cuando datos y semánticas los soporten, no derivarlos de agregados insuficientes. Etiquetas largas se leen (barras horizontales, wrapping, tooltip/tabla), estados vacíos y errores tienen altura estable, leyenda y tooltip accesibles, colores no son único código. El usuario elige colores, paleta de series, ejes, límites válidos, decimales, abreviación, títulos, subtítulos, prefijos/sufijos, mostrar detalles y acciones; estilos por widget con valores acotados, sin CSS/HTML arbitrario. Tabla exacta y CSV preservan formatos, nulos y neutralización de fórmulas.

Dirección visual: superficie analítica integrada en Twenty, sin estética de landing page ni cards sobredimensionadas. Tokens semánticos compartidos light/dark, tipografía del host, valores tabulares, escalas 12/14/16/20/24/32–40 según tarea, espacios 4/8/12/16/24, bordes y acento sobrios, paletas categóricas/secuenciales/divergentes accesibles. Densidad mayor en Studio y en bandeja, más aire en vista cliente. La composición prioriza la métrica o pregunta que se necesita responder. Botones secundarios se agrupan en menú y el usuario no ve acciones que no puede ejecutar. No atribuir puntuaciones de calidad visual sin captura real. El sistema se documenta en DESIGN.md y PRODUCT.md durante implementación y respeta estilos nativos del host; no aplicar CSS global a Twenty.

## 7. Publicación y navegación

Conservar la propiedad workspace-owned, compartida, no asociada a usuario o lifecycle de app. Usar MetadataApiClient delegado, resolver la página operacional real y generar un enlace canónico con omniDashboard y omniShortcut=managed-v1. Verificar que destino es el layout de Omnichannel de este workspace, no cualquier /page/. Detectar duplicados incluso enlaces manuales equivalentes, no apropiarse de ellos. El nombre de dashboard y de acceso pueden ser independientes; mostrar el existente y actualizar explícitamente.

Flujo: desde dashboard guardado → Publicar en menú → nombre prellenado, icono buscable, preview, confirmación. Iconos: catálogo local acotado y probado de nombres nativos soportados por Twenty (p. ej. IconLayoutDashboard, otros nombres verificados en versión 2.50); renderizar muestras con SVG declarativo o mecanismo oficial, sin importar la librería entera si rompe sandbox. No aceptar nombres arbitrarios sin validar. Poder editar icono del acceso gestionado y nombre desde el mismo lugar, retirar sin borrar dashboard. Posición/carpeta solo si API y permisos permiten y se verifica ownership; mientras no, mantener la publicación raíz que ya soporta el código. Nunca mover ni eliminar accesos personales, manuales o de terceros. En archivado, advertir si hay accesos vinculados y resolver su retirada de forma explícita, idempotente y verificable; no borrar registros ni enlaces ajenos. El botón de publicación está deshabilitado con explicación si falta LAYOUTS o si el borrador no se guardó.

Replicar el patrón para otros accesos de Omnichannel. La selección de iconos y estado se comparten entre superficies. Mantener compatibilidad con los enlaces ya instalados y evitar navegación falsa a la página de administración.

## 8. Resto de Omnichannel

| Superficie | Diseño objetivo | Preservar y comprobar |
| --- | --- | --- |
| Centro de administración | Navegación interna por áreas: Dashboards, Atención, Base de conocimiento, Canales, Integraciones, Accesos. Página completa, cabecera contextual y rutas navegables sin depender de un modal estrecho. | APPLICATIONS, apertura de páginas nativas, catálogos, navegación preflight, sin duplicar la sidebar del host. |
| Bandeja de conversaciones | Toolbar compacta, vistas guardadas, búsqueda y filtros reconocibles, tabla consistente, detalle/hilo contextual con respuesta accesible. | Filtros, enlaces profundos, paginación, cronología, propuestas/decisiones, permisos de edición de mensajes. |
| FAQs | Biblioteca y filtros, edición contextual en panel amplio, estado activa/inactiva, etiquetas y acciones agrupadas, validación de cambios, estado optimista por tarjeta con rollback. | Búsqueda/scopes, publicación, toggles sin reload global, textos largos e idiomas. |
| Canales | Lista con estado/configuración, onboarding progresivo por proveedor, acciones claras y confirmaciones destructivas. | Agrupación automática, IDs externos, políticas, borrado protegido; no imprimir secretos. |
| Integración n8n | Configuración guiada, campo de huella, ayuda por credencial y estado comprobable (sin simular conexión), feedback de error contextual. | Secretos, auth, endpoints, contrato de mensajes y propuestas; no modificar workflows/credenciales. |
| Catálogos y accesos | Reusar lista, formularios, diálogo y selector de iconos; separar objetos nativos de accesos publicados. | IDs de objetos, permisos y propiedad de navegación. |
| Estados transversales | Loading, vacío, error recuperable, denegado, guardado, selección, conflicto, confirmación. | Foco visible y restaurado, teclado, lector de pantalla, contraste WCAG 2.2 AA como objetivo, reducción de movimiento, scroll responsivo. |

No aplicar cambios a lógica de ingestión y automatización por estética. Las comprobaciones de regresión deben cubrir también el paquete de n8n si cambian contratos compartidos. Revisar cada superficie en tema claro/oscuro y en español/catalán, sin asumir que todos los textos están traducidos actualmente. Usar Intl del locale confirmado por host, fallback coherente y unidades explicitables.

## 9. Portabilidad multi-workspace

Exportar solo estructura/configuración: versión, layouts, tema, filtros, consultas, visualizaciones y valores configurados no secretos. Tratar textos, filtros y enlaces como potencialmente sensibles; advertir y ofrecer excluirlos cuando corresponda. Nunca exportar filas, respuestas, tokens, credenciales, IDs de navegación o IDs de usuario. Resolver fuentes/campos en el destino por nombres API estables y tipos compatibles; usar identificadores universales solo si están disponibles y son realmente estables entre workspaces. Preflight muestra coincidencias, ausentes, incompatibles, campos no accesibles, enlaces a remapear; el administrador elige correspondencias y no se descarta contenido silenciosamente. Importación de copia genera nuevo ID de dashboard y de widgets cuando proceda, conserva IDs al actualizar una configuración existente solo en una operación explícita. Los accesos se publican tras guardar y verificar roles, nunca copiados como URLs de otro workspace. Mantener el límite de tamaño actual hasta que se pruebe el soporte para ampliarlo. Exportar backup de configuración antes de actualizar; conservar migración legacy no destructiva e idempotente.

## 10. Secuencia de entrega

No es un plan aprobado ni código implementado. Las unidades se convierten en PRs de alcance acotado, pruebas primero, revisión y evidencia visual tras cada una.

1. P0: visor/Studio separados, resolvedor de capacidades, URL directa segura, lectura dedicada sin settings en visor, preview visual. Archivos base: support-overview.tsx, admin-full.tsx, admin-center.tsx, admin-navigation.ts, dashboard-page.tsx, dashboard-store.ts, dashboard-links.ts. Extraer DashboardViewer, DashboardCatalog y DashboardStudio de forma incremental; añadir pruebas de permisos y resolución de enlace. Conserva storage y visualizaciones.
2. P1: modelo y motor de layout, migración determinista, reducer y undo/redo, biblioteca/inspector; pruebas de colisiones, bounds, reordenación, migración, cancelación, viewport y teclado. Extraer dashboard-layout.ts y dashboard-editor-state.ts como funciones puras y componentes de Studio; validar el renderer antes de adoptar eventos.
3. P2: spike gráfico en Twenty 2.50 (pinned), luego ChartAdapter, tokens, tipos de gráficos y opciones avanzadas. Mantener engine de consultas, normalización y límites; ampliar pruebas de escalas, unidades, nulos, filtros y CSV.
4. P3: publicación desde Studio, picker de iconos, acceso canónico y ownership; tests de permisos, idempotencia, actualización, duplicados, accesos ajenos y errores API. Portabilidad: validación, preflight/mapeo y plantillas.
5. P4: consolidar design system y arquitectura de administración, bandeja, FAQs, canales, políticas, catálogos e integración n8n; pruebas de regresión por superficie.
6. P5: QA en workspace aislado 2.50 con Admin, Member mínimo y roles parcialmente autorizados; actualización desde 1.7.0 con dashboards existentes, migración e importación; documentación de operación y rollout; release estable solo con evidencia.

Las fases P1–P4 pueden desglosarse en PRs independientes, no mezclar un rediseño completo con la publicación npm. Mantener main instalable. Las decisiones de renderer/gestos se cierran por spike real, no por estética únicamente.

## 11. Criterios de aceptación y verificación

- Member abre enlace publicado por ID correcto, sin controles admin ni solicitudes a settings; filtros/período no modifican registro guardado; sin READ a definición ve error seguro. ID inexistente/archivado no abre un dashboard distinto. Acceso directo a Administración denegado; POST/PATCH de supportDashboards y metadata mutations realmente denegados por API al Member. Revisar también endpoints que usan rol de app, sin confundirlos con visor.
- Admin autorizado entra a Studio, agrega, configura, mueve y redimensiona con puntero y teclado; colisiones son deterministas, cancelación no pierde cambios, undo/redo funciona; recargar reproduce posiciones, configuración, IDs y consultas. Cambios de estilo/drag no relanzan consultas.
- Preview reproduce la presentación del visor y no expone handlers admin, no realiza escrituras ni usa otra identidad. Comprobar permisos de datos con sesión Member auténtica.
- Gráficos: valores y denominadores idénticos al motor previo para fixtures equivalentes; cero, null, negativos, ratings con escala explícita, etiquetas extensas, cardinalidad y límites correctos; interacción/tabla accesible. Vista sin overflow en 360/768/1440 px y ancho real de host, temas claro/oscuro, 200% zoom, teclado, reduced motion; pruebas manuales de lector de pantalla y táctil.
- Publicación desde dashboard: nombre/icono, enlace correcto a layout local, sin duplicados, actualización y retirada de acceso propio, no modifica entradas ajenas; sin LAYOUTS no puede mutar. Verificar que un Member puede abrir el acceso compartido después de recargar Twenty.
- Portabilidad: importación v2 anterior, export/import del layout nuevo sin pérdida, mapeo de campos incompatibles en workspace B, ningún dato o token cruza workspaces, IDs nuevos y accesos locales, archivo/migración idempotentes.
- Regresión: bandeja, hilo, FAQ toggle/scopes, canal, políticas, credenciales n8n, ingestión, propuestas, permisos, esquema, versiones y manifiestos. Mantener operaciones que funcionan.
- Rendimiento: capturar baseline y resultado con 1, 12 y 36 widgets y fuentes grandes; medir tiempo hasta datos visibles, tamaño de bundle, solicitudes, latencia percibida de drag y render en host. No fijar cifras de mejora sin medición. Mantener límite, cancelación y caché de consultas nativas.
- CI: corepack yarn install --immutable; corepack yarn release:check; corepack yarn check; corepack yarn test; corepack yarn twenty dev:build --tarball y verificación de LICENSE. Añadir tests de regresión antes de cada cambio, confirmar fallo inicial y verde posterior. CI de tests unitarios no equivale a UI validada; evidencias visuales, pruebas de permisos REST/metadata y actualización real son puertas separadas.
- Preflight de release: PR revisada, todas las pruebas verdes, cambios en README/DESIGN/PRODUCT y guía de rol, changelog, versión coherente, artefacto de Twenty Marketplace; no publicar beta/stable sin cumplir condiciones y procedimiento de release acordado.

## 12. Pendientes y riesgos

- La revisión de código ha confirmado las limitaciones y oportunidades, no el comportamiento efectivo de todos los roles. Se necesita workspace de prueba con dos sesiones y datos sintéticos.
- Compatibilidad concreta de librerías, medición, pointer capture, eventos y visibilidad por rol/carpeta de Twenty 2.50 requiere pruebas; ninguna dependencia nueva se ha instalado.
- Las escrituras concurrentes, publicación y archive implican operaciones separadas. Evitar promesas de transacciones y permisos granulares no soportados.
- Preservar el aislamiento del workspace y no convertir el token de aplicación (más amplio) en un atajo para dashboards.
- No se ha ejecutado una evaluación visual de cada superficie en la instancia ni se han modificado archivos de producto en esta propuesta. El documento define el criterio para el rediseño, no certifica que esté terminado.
