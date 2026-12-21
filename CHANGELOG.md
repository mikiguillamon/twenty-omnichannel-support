## 2.10.1 — Carga de paneles y conversaciones

- Los paneles publicados consultan primero los metadatos de conversaciones, mensajes y evaluaciones. Si utilizan otros objetos, el visor completa la búsqueda con el catálogo del espacio. Los gráficos comparten las lecturas disponibles sin esperar a que terminen los tres primeros.
- La bandeja agrupa las consultas de canales, tipos, categorías y vistas guardadas. Si una lista necesita varias páginas, se carga por separado.
- Con la sesión iniciada, los controles se muestran mientras se comprueban los colores del espacio.

## 2.10.0 — Categorías múltiples, importación de FAQ y edición de dashboards

- Las FAQ y conversaciones admiten varias categorías. Se pueden crear por nombre, consultar y filtrar desde la interfaz, la API y el nodo de n8n 0.3.0. La categoría actual sigue siendo la principal.
- El gestor importa archivos .xlsx, CSV y TSV o celdas pegadas. Permite asignar columnas y revisar duplicados. Las preguntas sin respuesta quedan pendientes y las respondidas se guardan en borrador por defecto.
- Dashboard Studio permite ajustar la altura desde el borde inferior, desplazarse al arrastrar, intercambiar widgets de tamaños distintos y elegir una posición de destino.

## 2.9.1 — Comparaciones más rápidas en los gráficos

- El visor consulta en paralelo el periodo actual y el anterior. Los gráficos comparten un máximo de seis lecturas simultáneas por tanda.
- Al cambiar de periodo, se descartan las consultas pendientes del filtro anterior. Los dashboards existentes conservan su configuración.

## 2.9.0 — Reorganización de dashboards

- El lienzo muestra el destino al arrastrar. Si el espacio está ocupado, conserva el diseño. Puedes intercambiar dos widgets del mismo tamaño arrastrando uno sobre el otro.
- **Organizar widgets** muestra el dashboard a escala para intercambiar posiciones y tamaños, elegir huecos libres, mover filas enteras o previsualizar y aplicar una distribución automática.
- Al redimensionar, el editor propone un hueco libre si hay solapamientos. Puedes cancelar el arrastre con Esc y deshacer o rehacer cada cambio con el teclado.

## 2.8.2 — Color principal en los widgets existentes

- Los indicadores y gráficos de una sola serie conservan el color principal del espacio de trabajo al cambiar la apariencia. El visor solo ajusta el tono si apenas se distingue del fondo. Se respetan los colores propios de cada widget y las paletas de los gráficos con varias series.

## 2.8.1 — Acceso más rápido cuando la apariencia tarda en responder

- Si Twenty ya ha identificado al usuario y el espacio no proporciona colores iniciales, los controles se muestran tras un máximo de 300 ms de espera por el tema. La consulta continúa en segundo plano y aplica los colores guardados si llegan después.
- Se conserva el tema inicial cuando está disponible. Guardar un color o salir de la página cancela la respuesta pendiente.

## 2.8.0 — Menos esperas en dashboards y conversaciones

- El visor carga el dashboard sin el editor de Studio. Solicita los permisos en paralelo, comparte cálculos idénticos y cancela las consultas pendientes al cambiar los filtros.
- Twenty puede calcular las series de recuentos por día o mes en el servidor. Las consultas de columnas ligeras leen más registros por página.
- La bandeja abre la vista enlazada antes de completar la lista de vistas. Reduce las consultas de etiquetas, mensajes y destinatarios, y evita recalcular las filas sin cambios.
- La recepción de mensajes agrupa las búsquedas de contactos y usuarios y reduce los datos que devuelven las escrituras.

## 2.7.1 — Gráficos de anillo adaptables

- Los gráficos de anillo eligen entre colocar la leyenda debajo o al lado según el ancho, la altura útil y las categorías visibles. Las etiquetas largas se ajustan a varias líneas.
- El visor, el lienzo y la vista previa adaptan el diámetro al espacio disponible al redimensionar el widget o cambiar de página, conservando las medidas guardadas.

## 2.7.0 — Más espacio para los datos y la edición

- Los dashboards ajustan los márgenes de cada tarjeta a su ancho y alinean las cifras y las leyendas. En tabletas caben hasta cuatro indicadores compactos por fila.
- El editor aprovecha mejor el espacio de la vista previa, la galería y los controles de datos, estilo, tamaño y posición. Las notas largas se pueden recorrer con el teclado sin estirar la fila.
- La bandeja muestra las conversaciones más arriba y la administración reúne sus secciones en un selector en pantallas estrechas. Se han unificado los controles de canales, políticas, preguntas frecuentes, apariencia, accesos e integración con n8n.

## 2.6.0 — Widgets adaptables y carga de la apariencia

- Elige **Compacto**, **Medio**, **Ancho** o **Completo** en cada widget. También puedes ajustar las medidas y la posición exactas.
- Los dashboards adaptan la distribución, los valores, las etiquetas y las leyendas al espacio disponible. El editor permite ordenar y redimensionar los widgets desde el móvil.
- Omnichannel espera a conocer la apariencia del espacio de trabajo antes de mostrar los controles. Los widgets ajustan el contraste del color heredado y respetan los colores personalizados.

## 2.5.0 — Apariencia por workspace

- Configura el color principal y la paleta desde **Administración Omnichannel → Espacio de trabajo → Apariencia del espacio de trabajo**. Los dashboards y las demás pantallas de Omnichannel comparten esa configuración en el mismo workspace.
- Elige colores predefinidos o personalizados. Si un widget tiene un color o una paleta propios, sigue aplicándolos.

## 2.4.0 — Paginación, visibilidad y colores de los dashboards

- Activa o desactiva la paginación y elige cuántos elementos muestra cada página desde el panel de Estilo del widget.
- Elige qué elementos se muestran en cada widget, como el recuento de registros, las notas, las etiquetas y la leyenda. También puedes ocultar métricas individuales de un análisis.
- Configura un color principal y una paleta para cada dashboard. Usa colores predefinidos o personalizados y ajusta la paleta de un widget si lo necesitas.

## 2.3.0 — Preguntas sin respuesta e idiomas

- Los accesos del menú abren el dashboard publicado directamente. La selección de dashboards está en Studio.
- La pestaña de preguntas sin respuesta muestra cuántas quedan pendientes y permite ordenarlas por frecuencia o fecha. Responde para publicar la FAQ o descártala para moverla a la papelera de Twenty.
- La interfaz y los metadatos compatibles siguen el idioma activo en Twenty en catalán, castellano e inglés.

## 2.2.3 — Lista de enlaces en Dashboard Studio

- Añade uno o varios enlaces a un dashboard. Cada entrada tiene un título, un destino HTTPS o una ruta de Twenty, y un icono que puedes personalizar con un color u ocultar.

## 2.2.2 — Detalles de gráficos y respuestas únicas

- Los gráficos muestran la categoría, fecha o valor al pasar el puntero, enfocar o tocar un elemento. Las series y los gráficos por hora se recorren con las flechas.
- El widget Respuestas únicas muestra los valores completos de un campo. Excluye respuestas vacías y permite recorrer la lista por páginas.
- Las etiquetas automáticas de las métricas pueden mostrar el nombre del campo con o sin la operación.

## 2.2.1 — Columnas y ajustes de Dashboard Studio

- Los análisis guardados como columnas vuelven a mostrar el gráfico en el editor y en el visor. Las preguntas con la misma operación comparten escala y las operaciones distintas se muestran en gráficos independientes.
- El selector de visualización queda junto al modo de análisis. El panel de Estilo muestra los controles aplicables y las columnas permiten consultar los nombres y valores completos.
- Las categorías solapadas se muestran como barras cuando se ha elegido un anillo. Los mapas de calor se adaptan al ancho de la tarjeta.

## 2.2.0 — Editor de widgets con vista previa

- Configura cada widget en un editor dedicado con datos del workspace. Aplicar los cambios crea un único paso en el historial del lienzo.
- La galería muestra ejemplos de cada visualización. El lienzo ocupa todo el ancho y muestra cómo se recolocan las tarjetas durante el arrastre o el redimensionado.
- En móvil, alterna entre configuración y vista previa sin recorrer el formulario. Los controles táctiles permiten reordenar y cambiar de tamaño.
- D3 calcula formas y escalas. Las series se pueden recorrer con puntero o teclado, los anillos resaltan segmentos y los rankings se pueden filtrar pulsando una fila.
- Se conserva el estado de entrega de un mensaje al procesar confirmaciones de entrega concurrentes.

## 2.1.0 — Rediseño de Dashboard Studio

- La galería crea widgets con un objeto, campos compatibles y un título sugerido. El inspector permite cambiar sus datos, presentación y posición.
- El lienzo conserva las 12 columnas al abrir el inspector en escritorio. Las tarjetas se pueden arrastrar, redimensionar y ordenar con el teclado. En móvil se muestran en una columna con controles de orden y tamaño.
- Se retiran las tablas de detalle, el explorador de registros y la copia de CSV. Los widgets de tabla ya guardados se presentan como gráficos de barras.
- Las series y los anillos se adaptan al espacio de la tarjeta. El editor conserva el foco del teclado al reordenar un widget y permite recuperar el borrador o descartarlo desde una pantalla táctil.

## 2.0.0 — Dashboard Studio y experiencia operativa

- Cuadrícula de 12 columnas con coordenadas persistentes, resolución de colisiones, previsualización del movimiento, inspector de posición e historial de hasta 50 operaciones. La edición y la vista de cliente permanecen separadas.
- Nuevas opciones gráficas: paletas, escalas, objetivos, barras apiladas, apilado al 100 %, ranking lollipop, donut SVG, mapa de calor por hora y progreso de KPI. Se mantienen los valores exactos y los avisos de consultas incompletas.
- Publicación directa de dashboards en el menú del workspace, selector de 23 iconos, edición y retirada de enlaces gestionados. Se requieren los permisos correspondientes de Twenty.
- Al cerrar el panel de publicación se retiran sus controles. Al seleccionar otro dashboard, se muestra únicamente el acceso correspondiente al panel seleccionado.
- Plantillas portables con revisión de objetos y campos de destino. La exportación portable omite filtros, valores de porcentaje y enlaces; la exportación completa se mantiene.
- Administración agrupada por áreas. Dashboard Studio conserva su borrador al cambiar de sección dentro del centro.
- FAQs con filtro por categoría y vista compacta; bandeja con filtros desplegables y eliminables individualmente; búsqueda y filtros de canales.
- Confirmación individual al activar un canal, protección frente a operaciones repetidas, detección de cambios pendientes en políticas y ajustes n8n.
- Compatible con Twenty 2.50. Sin cambios de objetos, UUID, dependencias o API de ingestión desde 1.8.0. Los dashboards anteriores siguen siendo legibles; las exportaciones con coordenadas usan esquema 3.

La candidata incorpora correcciones para restaurar copias JSON con sangría y reasignar campos de plantillas entre workspaces. La suite contiene 303 pruebas. La actualización desde 1.8.0, la portabilidad con esquemas distintos y el visor con un miembro de consulta se comprobaron en pilotos locales de Twenty 2.50.0. Consulta la [evidencia y las comprobaciones pendientes](docs/QA_2_0_0.md).

## 1.8.0 — Visor de cliente y previsualización

- Los accesos publicados abren un visor de consulta independiente, sin controles de administración.
- Dashboard Studio comprueba los permisos efectivos de Twenty y permite previsualizar borradores sin guardarlos.
- Los enlaces inválidos o no disponibles no muestran otro dashboard. El visor no consulta ajustes administrativos; los dashboards heredados deben migrarse desde Studio.
- Se conservan las configuraciones, los identificadores y los enlaces existentes.

## 1.7.0 — Dashboards interactivos

- Filtros de exploración y períodos temporales por dashboard, sin modificar la configuración compartida.
- Filtrado cruzado por categorías con valores originales y consulta paginada de registros autorizados.
- Exportación CSV de resultados calculados, con protección frente a fórmulas en hojas de cálculo.

## 1.6.0 — Motor analítico híbrido

- Agregaciones nativas de Twenty para indicadores, medias de encuestas, agrupaciones escalares y distribuciones compatibles.
- Validación de integridad de agrupaciones, conservación de valores nulos y deduplicación de consultas.
- El motor local mantiene su límite de 3.000 registros para operaciones sin equivalencia nativa segura.

## 1.5.1 — Integración n8n y visualizaciones

- Configuración de n8n desde la administración de cada workspace: huella de credencial, URL de Wait y gestión segura de secretos.
- Barras y columnas multiserie, KPI múltiples y colores por métrica.
- Escalas con valores negativos, tablas de datos exactos y tratamiento diferenciado de nulos y ceros.

## 1.5.0 — Dashboard Studio

- Nuevo widget de análisis avanzado con comparación de métricas, agrupación por varios campos y distribución de respuestas individuales o combinadas.
- Añade tablas multicolumna y barras horizontales y verticales, soporte de puntuaciones y tratamiento de valores vacíos y negativos.
- Configuración de apariencia por widget, pestañas de edición y duplicación. Se mantienen los dashboards y accesos existentes.
- El límite de 3.000 registros por fuente sigue vigente; no se muestran agregaciones incompletas como definitivas.

## 1.4.0 — Chat por contacto y nodo n8n v2

- Los mensajes directos pueden continuar la conversación de la misma identidad después de cerrar el caso o de varios días de inactividad. El nodo de n8n 0.2.0 activa esta agrupación al registrar WhatsApp, Instagram o Telegram.
- El nodo puede crear una Persona a partir del nombre y los apellidos de una identidad de chat nueva. Permite configurar los metadatos de conversación durante el registro, buscar FAQs y trabajar con los registros del plugin.
- La credencial compartida **Twenty API** admite la autorización de propuestas y mensajes por ID mediante su huella. Los flujos guardados con el nodo v1 siguen disponibles.

## 1.3.0 — Revisión de respuestas y registro por conversación

- Añade propuestas de respuesta para correo, WhatsApp y los demás canales a partir de un mensaje entrante ya registrado.
- Permite editar y enviar la propuesta desde el historial. n8n recibe el texto aprobado al reanudar Wait.
- Registra mensajes en una conversación existente con su `caseId` y un identificador estable del mensaje. Los reintentos conservan el historial y la fecha de última actividad.

## 1.2.3 — Ventana de conversación y mensajes diferenciados

- Abre el historial en una ventana sobre la bandeja y conserva los filtros y la posición de la lista al cerrarla.
- Alinea los mensajes recibidos a la izquierda y los salientes a la derecha. Las propuestas y los borradores tienen su propio estado.
- Muestra primero la parte más reciente del historial y permite desplazarse hacia arriba para consultar mensajes anteriores.

## 1.2.2 — Actualización con vistas personalizadas

- Evita que Twenty intente registrar una columna de etiquetas ya añadida por el workspace a una vista nativa.
- Las etiquetas siguen disponibles en los filtros de la bandeja y del gestor de FAQs, en la ficha de conversación y en las agrupaciones de los dashboards.

## 1.2.1 — Historial de conversaciones y etiquetas en dashboards

- Abre el historial de correo y chat al pulsar el asunto en la bandeja. La ficha se abre desde el historial.
- Guarda el contenido recibido por la API de ingestión en texto plano con sus saltos de línea. Muestra el HTML de mensajes anteriores como texto al consultar el historial.
- Permite seleccionar etiquetas propias en la bandeja y agrupar por cada etiqueta en dashboards. Las variantes de mayúsculas y Unicode de una misma etiqueta comparten grupo.
- Muestra los nombres de los estados y canales en las visualizaciones y los filtros de dashboards.
- Da acceso directo a **Incluir** y **Excluir** en los filtros de widgets, con opciones legibles y edición de las condiciones activas.

## 1.2.0 — Conversaciones, etiquetas y datos del workspace

- Abre la ficha de Twenty desde el título de la conversación y ofrece una vista previa en la bandeja.
- Añade etiquetas y etiquetas propias a los filtros, las vistas guardadas y las columnas de conversaciones y FAQs.
- Permite usar objetos del workspace en los dashboards según los permisos del usuario y filtrar o agrupar sus campos compatibles, incluidos arrays.
- Permite renombrar páginas y enlaces de Omnichannel en el menú y crear accesos con nombre propio para las vistas nativas.

## 1.1.0 — Bandeja de conversaciones y propuestas de correo

- Administración a ancho completo, con accesos y dashboards adaptables a escritorio, tableta y móvil.
- Bandeja con búsqueda, filtros por canal, buzón, tipo, estado, categoría y seguimiento, y vistas guardadas con accesos al menú de Twenty.
- Historial paginado, edición del estado de la conversación y acceso a grabaciones y transcripciones de llamadas.
- Propuestas de respuesta por correo que se pueden editar, confirmar o descartar desde el historial. La decisión reanuda la ejecución de n8n mediante su nodo Wait.

## 1.0.2 — Fiabilidad de ingestión, FAQs y dashboards

- Recupera los casos de revisión cuando un reintento completa la escritura de un mensaje.
- Separa el historial y el destinatario al cambiar de conversación y resuelve los alias de WhatsApp antes de habilitar la respuesta cuando son necesarios.
- Corrige la búsqueda de FAQs y protege sus alcances cuando falla la lectura del registro.
- Pagina los dashboards guardados, corrige los widgets de FAQs y adapta los accesos compartidos a los permisos y la propiedad de navegación de Twenty 2.50.
- Refuerza la cola, la validación y los reintentos del workflow de publicación en npm.

## 1.0.1 — Administración y accesos de dashboards

- Administración de Omnichannel con pestañas horizontales adaptables y mayor aprovechamiento del ancho disponible.
- Gestión de accesos compartidos a dashboards: creación, renombrado y retirada desde Ajustes.
- Protección de enlaces personales, enlaces creados manualmente y navegación de otras aplicaciones; solo se gestionan accesos identificados por Omnichannel.
- Pruebas de regresión de enlaces y operaciones de navegación. Compatible con Twenty 2.50.

## 1.0.0 — Omnichannel con administración separada

- Retira la carpeta técnica y sus enlaces de la navegación del plugin; la administración pasa a **Ajustes → Aplicaciones → Omnichannel Support** bajo los permisos nativos de Twenty.
- Los usuarios trabajan mediante enlaces compartidos creados por el workspace; la API, las FAQs y la base de datos mantienen sus UUID y funcionalidades.
- Consolidación del editor de dashboards con drag & drop y resize, nuevo almacenamiento `supportDashboards` y migración no destructiva.
- **Migración obligatoria:** instalar primero `0.3.0-beta.27` y preparar los enlaces personalizados antes de retirar la carpeta, porque Twenty 2.50 borra en cascada los enlaces anidados.

## 0.3.0-beta.27 — transición segura al centro administrativo

- Incluye el nuevo centro administrativo en Ajustes, edición bidimensional de dashboards, almacenamiento independiente `supportDashboards` y migración de dashboards anteriores conservando el original.
- Incorpora una herramienta que detecta y traslada a la raíz los enlaces compartidos del workspace que aún están dentro de la antigua carpeta Omnichannel.
- **Por seguridad conserva la carpeta y sus 10 accesos internos originales**: Twenty 2.50 eliminaría en cascada enlaces personalizados anidados al retirarla sin preparación previa. La eliminación queda para la 1.0.0.
- Mantiene la API de ingestión, FAQs y sus datos existentes; incorpora pruebas de regresión.

## Unreleased — camino a Omnichannel Support 1.0.0

- Mueve la administración de la aplicación a **Ajustes → Aplicaciones → Omnichannel Support → Administración Omnichannel**, bajo el permiso nativo `APPLICATIONS` de Twenty 2.50.
- Retira las 11 entradas de navegación propiedad de la aplicación, incluida la antigua carpeta lateral Omnichannel. Los enlaces creados independientemente en el workspace no forman parte del manifiesto de la app y permanecen administrados por Twenty. **Antes de actualizar**, hay que convertir en enlaces propios del workspace las entradas de la app que se hayan movido fuera de la carpeta.
- Reúne dashboards, FAQs, configuración de canales, políticas de conversación y enlaces a todos los objetos nativos en un centro administrativo reutilizando los componentes existentes.
- Sustituye las flechas y controles +/- del editor de dashboards por el arrastre desde la cabecera y el redimensionamiento mediante un tirador en la esquina. Mantiene configuración, IDs, período y enlaces de los dashboards existentes.
- Unifica estilos de canales y políticas con las nuevas FAQs y dashboards; los cambios de estado de canal actualizan la tarjeta sin recargar todo el listado.
- Separa el almacenamiento operativo de dashboards en el objeto `supportDashboards`, con permisos propios. Incluye migración explícita e idempotente desde `supportSettings` sin borrar los registros antiguos, y pruebas de no regresión.
- Amplía pruebas de compatibilidad y documentación de instalación y migración. **Aún no es una release publicada**: faltan las pruebas de permisos y actualización de un workspace real.


## 0.3.0-beta.26 — FAQs instantáneas y editor visual de dashboards

- Actualiza el interruptor Activa de las FAQs en la tarjeta afectada sin recargar el listado. Bloquea clics repetidos y recupera el estado anterior si la API falla.
- Mejora las visualizaciones de dashboards: ejes y fechas más legibles, barras e histogramas, distribuciones donut con porcentajes, tablas y estados de carga/vacío/error.
- Permite reordenar los widgets con arrastre y soltado, flechas accesibles y opciones para ampliar o reducir el ancho.
- Añade enlaces internos directos por dashboard para crear accesos en la barra lateral principal de Twenty 2.50. El usuario decide su ubicación mediante las herramientas nativas de Twenty.
- Conserva el esquema v2 de dashboards, los UUID y la API del plugin. Compatible con los cambios publicados en las betas 24 y 25.


## 0.3.0-beta.25 — Dashboards configurables

- Nuevo editor de dashboards Omnichannel por workspace con KPIs, gráficos, filtros, períodos y layouts persistidos en Twenty.
- Métricas de conversaciones, mensajes, evaluaciones, canales y FAQs, con exportación/importación de configuraciones.
- Conserva íntegramente los cambios en FAQs publicados en beta.24; no altera sus objetos ni APIs.
- Paginación y límite explícito de datos para evitar presentar agregados parciales como completos.

## 0.3.0-beta.24 — Interacción de FAQs: toggle, iconos y editor lateral

- Sustituye el checkbox Publicada por un toggle accesible «Activa» (PUBLISHED ↔ DRAFT), sin alterar el estado persistido ni el filtro de publicación del bot.
- Sustituye Editar y Archivar por botones con iconos SVG accesibles, e incluye Restaurar para FAQs archivadas.
- Traslada el formulario de creación y edición al panel lateral nativo de Twenty 2.50 (`SidePanelPages.ViewFrontComponent`), evitando modales personalizados no soportados por el SDK.
- Mantiene categorías, opciones avanzadas, permisos de usuario, confirmación de archivo y API de FAQs; incorpora pruebas de regresión.
- No modifica los objetos, UUID ni la navegación de Omnichannel.


## 0.3.0-beta.23 — Corrección de actualización del gestor visual de FAQs

- Corrige el rechazo de Twenty 2.50 al actualizar la navegación: el identificador ya instalado de «FAQs» conserva su tipo OBJECT y abre la tabla nativa, ahora llamada «FAQs (tabla)».
- Registra «FAQs» visual como una entrada PAGE_LAYOUT nueva, con un UUID propio. No modifica el tipo de ninguna entrada existente.
- Elimina la definición provisional de la entrada de tabla introducida en beta.22 (que no llegó a instalarse en los workspaces afectados) y añade una prueba de regresión del tipo y del UUID estable.
- Mantiene todos los objetos, relaciones, FAQs existentes y endpoints sin cambios. No requiere desinstalación ni migraciones de datos.


## 0.3.0-beta.22 — Gestor visual de FAQs

- Añade un gestor de FAQs dentro de Omnichannel con tarjetas agrupadas por categoría, búsqueda textual, filtros de estado, idioma y alcance, y listado paginado visualmente.
- Permite crear y editar preguntas y respuestas desde la misma pantalla, con opciones avanzadas para variantes, etiquetas y referencias.
- Permite publicar, pasar a borrador, archivar y restaurar sin eliminar datos. Conserva también el acceso a las vistas nativas de Twenty.
- Respeta el usuario y los permisos del workspace mediante RestApiClient sin credenciales de aplicación, y usa paginación REST por cursor para cargar registros completos sin ocultar resultados silenciosamente.
- Mantiene los objetos y sus identificadores universales; no modifica el endpoint de búsqueda de bots ni los flujos de n8n.


## 0.3.0-beta.21 — Filtro REST validado en EGORA

- Corrige el error 502 persistente del buscador: Twenty 2.50 rechaza también `containsIlike` en el parser REST para `scopeTags` aunque su tipo sea ARRAY.
- La API filtra por estado publicado y coincidencias textuales en origen; Omnichannel comprueba los alcances de cada candidata antes de puntuarla o devolverla, con un límite estricto de 200 candidatas.
- Normaliza también las etiquetas guardadas como nombres legibles (`General`, `Campus Hivern`) sin alterar registros ni relajar la exclusión de FAQs sin etiqueta o con otros alcances.
- Añade pruebas de regresión para el filtrado real de Twenty 2.50 y los nombres de alcance existentes.
- No cambia la estructura de datos, la ruta, el payload ni la autenticación del endpoint.


## 0.3.0-beta.20 — Búsqueda de FAQs compatible con Twenty 2.50

- Corrige el error 502 causado por `scopeTags[containsAny]` sobre campos ARRAY: utiliza el operador `containsIlike` con scopes combinados mediante `or`.
- Conserva términos acentuados y distribuye el presupuesto de búsqueda entre conceptos.
- Corrige la paginación con cursores opacos y evita rechazar exactamente 200 coincidencias.
- Añade pruebas de regresión y documentación de integración.


## 0.3.0-beta.19 — Búsqueda inteligente de FAQs

- Nuevo endpoint de búsqueda de FAQs por lenguaje natural, autenticado mediante la API Bearer habitual de Twenty.
- `scopeTags` como filtro de la petición; incluye `GENERAL` y excluye borradores, FAQs sin alcance y resultados fuera de filtro.
- Recuperación acotada y relevancia determinista multilingüe ES/CA basada en preguntas, variantes y respuestas.
- Documentación y pruebas para integración desde n8n sin nodos Code. No se añade un registro de bots ni secretos adicionales.


## 0.3.0-beta.18 — Creación automática de Categorías y Tipos

- Permite crear automáticamente Categorías y Tipos al recibir códigos nuevos en la API de ingestión, usando el mismo valor para nombre y código.
- Reutiliza entradas existentes y resuelve concurrencia mediante índices únicos, sin generar duplicados ni reactivar registros deshabilitados.
- Evita que los UUID desconocidos creen registros y actualiza las pruebas, la referencia de API y la guía de n8n.


## 0.3.0-beta.17 — Tipos de conversación y alcance de FAQs

- Añade un catálogo configurable de Tipos para conversaciones, separado del de Categorías, con asignación por código o ID desde la API.
- Permite que cada mensaje nuevo actualice asunto, tipo, categoría, estado, etiquetas, responsable y otros metadatos de la conversación sin alterar los campos omitidos.
- Incorpora Alcance multietiqueta en las FAQs, con un editor específico y filtros para bots por alcance General y alcances concretos.
- Conserva las relaciones y los datos de las versiones anteriores, refuerza las validaciones y amplía las pruebas y la documentación de integración.


## 0.3.0-beta.16 — Accesos de respuesta por canal

- Añade **Responder** debajo del historial de conversación para abrir WhatsApp, el correo, Telegram, Instagram o el marcador de llamadas en una aplicación externa cuando hay un destinatario válido.
- Resuelve el destino desde la conversación y la identidad externa vinculada; WhatsApp también reconoce alias PN y evita abrir números a partir de LID o identificadores ambiguos.
- Deshabilita la acción cuando falta información fiable y aclara que abrir el enlace no registra automáticamente el mensaje enviado en Twenty.
- Incorpora pruebas del enrutamiento por canal y la validación de destinatarios. Sin cambios en el esquema ni en la API de ingestión.

- La ingestión admite nombres y apellidos explícitos y completa los campos nativos vacíos de la Persona sin sobrescribir datos existentes.
- Los eventos de llamadas telefónicas pueden llevar grabación HTTPS y transcripción, que se incorporan también al detalle de conversación.
- El historial permite reproducir las grabaciones de llamadas directamente desde el navegador, siempre que la URL sea accesible y el formato compatible.
- Se amplían las pruebas de ingesta, vinculación segura e idempotencia de contactos y llamadas.

# Changelog

## 0.3.0-beta.12 - Conversation metadata, phone calls and workspace overview

- Added conversation states `AUTOMATED`, `INFORMATIONAL` and `WAITING_INTERNAL`, plus follow-up tracking, language, comments, transcription and recording links.
- Extended the authenticated ingestion API so each new message can set or update conversation status and metadata. Delivery notifications remain separate, and retries do not reapply stale conversation changes.
- Added `PHONE` channels, call-level transcriptions and recording URLs. Call transport and audio storage remain external.
- Renamed the customer-support menu to **Omnichannel** and the case object to **Conversaciones** in the interface. REST resource names and existing universal identifiers are unchanged.
- Added an Omnichannel tab and view on native People records to expose related conversations and identities.
- Switched overview counters from the previous GraphQL request to separate REST queries. Visibility of the four built-in KPIs is configurable per workspace; native Twenty dashboards provide additional charts.
- Expanded integration tests and SDK checks. See [API reference](docs/API_REFERENCE.md), [n8n integration](docs/INTEGRACION_N8N.md) and [upgrade checklist](docs/CHECKLIST_PILOTO.md).


## 0.3.0-beta.11 — Channel deletion permission fix

- Grant the application's role `Destroy` for Support Channels only, while keeping conversations and identities protected.
- Surface HTTP and validation failures when Twenty rejects channel removal.
- Preserve the confirmation step, disabled-only restriction and historical messages.


## 0.3.0-beta.9 — Safe channel removal

- Add explicitly confirmed removal for disabled channels, with re-validation before deletion.
- Preserve Cases, Messages and External Identities using existing SET_NULL relations.
- Require the current user’s Twenty Destroy permission; external n8n workflows are not changed.
- Document data retention and installed-app update controls.

## 0.3.0-beta.8 - Marketplace copy and documentation

- Rework the README for Marketplace visitors, with a concise explanation of customer support workflows and working links to the guides.
- Move developer setup, verification and release details to `CONTRIBUTING.md` and the dedicated documentation.
- Set the Marketplace category to Communication and clarify the application's short description.
- Correct outdated references in the n8n integration, channel policies, identity aliasing and installation guides. No CRM objects, fields or workflow behavior change.


## 0.3.0-beta.7 — WhatsApp PN JID / LID handling

- Add `supportIdentityAliases` to associate a WhatsApp phone JID and LID with one logical external identity, scoped to the provider and receiving account.
- Preserve both original chat identifiers and the provider message ID on each Message.
- Add collision-safe alias resolution helpers and regression tests; conflicting identities must be reviewed rather than automatically merged.
- Document resolution using n8n's Twenty CRM node, including single-identifier events, reversed PN/LID order and outbound tracking.
- This update only adds data structures; it does not modify provider integrations or n8n workflows.


## 0.3.0-beta.6 — Per-channel conversation policies (candidate)

- Add Email, WhatsApp, Instagram and Telegram channel types. Configure per-channel routing (thread, individual message, hybrid, session or manual) from the Channel management page.
- Add configurable continuation and reopen windows, optional n8n semantic classification thresholds, ambiguity handling and disabled-by-default auto-close.
- Add `supportExternalIdentities` to identify provider-scoped users and optionally link them to native People, Channels and Cases.
- Preserve existing object and field identifiers; existing channel records keep their data, with policy defaults applied by the UI until explicitly saved.
- Document the native Twenty CRM node integration and update schema checks. The app itself does not call any AI model or modify n8n workflows.


## 0.3.0-beta.5 — MIT license in npm package (candidate)

- Preserve the canonical MIT `LICENSE` in the generated npm distribution using the Twenty CLI packaging lifecycle.
- CI and public release workflow now inspect the actual tarball and fail if `package/LICENSE` is absent or differs from the source file.
- GitHub Actions publication of `0.3.0-beta.4` succeeded with signed npm provenance. No runtime changes to Twenty objects, IDs or workflows.


## 0.3.0-beta.4 — publicada en npm con OIDC y provenance

- Nueva versión prerelease para probar GitHub Release → GitHub Actions → npm Trusted Publishing con OIDC y provenance.
- Sin cambios funcionales: conserva los identificadores universales y el modelo de datos de Twenty.
- Publicación de npm `beta` verificada mediante GitHub Actions; el artefacto de esta versión no incluía el texto `LICENSE`, corregido en beta.5.


## Public MIT licensing — 2026-11-03

- Approved open-source distribution: MIT License and full copyright notice for Just For Fun 360, S.L.
- Set `package.json` to `private: false` and `license: MIT`, preserving version `0.3.0-beta.3` as the first public candidate.
- Updated release preflight tests to require MIT for npm releases.
- Does not automatically publish to npm or modify existing Twenty installations.


## 0.3.0-beta.3 — candidato de distribución (no publicado)

- Preparar nombre público `twenty-omnichannel-support` y metadata de repositorio y soporte; conservar los UUID internos de la app.
- Unificar publicación npm con la guía de Knowledge: GitHub Release (published) → `publish.yml` → npm Trusted Publishing/OIDC y provenance.
- Bloquear la publicación pública mientras `private: true` y licencias/validaciones no estén aprobadas.
- Añadir preflight y pruebas de release, instalaciones inmutables con Yarn y documentación de bootstrap.
- Retirar el antiguo workflow con formulario manual y Environment `npm-publication`. No elimina el Environment de GitHub usado por otros procesos.
- Sin cambios funcionales ni migraciones de datos en Twenty o n8n.


## 0.3.0-beta.2 — Configuración de canales por workspace

- Nueva pantalla de Canales, con creación y cambio de estado dentro de Twenty.
- Nuevas instancias en DISABLED para evitar activaciones accidentales.
- Eliminados los accesos fijos del menú a Email, WhatsApp y vistas técnicas; vistas y registros conservados.
- Resumen con canales activos del workspace; los contadores históricos permanecen sin filtros.
- Guía de configuración integrada y documentación de API/n8n.
- Sin eliminación de objetos ni modificaciones de workflows externos.


## 0.3.0-beta.1 — Piloto privado

- Modelo de siete objetos: FAQs, Categorías, Consultas, Mensajes, Ajustes de soporte, Canales y Evaluaciones.
- Relaciones bidireccionales con Personas y Tareas nativas de Twenty.
- Dimensiones separadas de estado técnico, resultado operativo y evaluación humana.
- Historial de mensajes entrantes/salientes, borrador generado, decisión de respuesta y acuses de envío.
- Página de consulta con visor cronológico de mensajes y tablas de relaciones editables bajo permisos.
- Página de Resumen y vistas nativas de Email, WhatsApp, pendientes de agente, errores técnicos y respuestas incorrectas.
- Publicación privada desde GitHub Actions; enlace de instalación UI compartible dentro del servidor.
- Workflow preparado (no habilitado públicamente) para npm/Marketplace con OIDC/provenance.
- Pruebas locales estructurales y de sintaxis; compilación de SDK y pruebas de servidor todavía pendientes.

## 0.2.0 — Prototipo no desplegado

- FAQs, Consultas, Mensajes, Categorías y Ajustes configurables, con índices y vistas básicas.
