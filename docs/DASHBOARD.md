# Dashboards Omnichannel

Omnichannel incluye su propio editor de dashboards para Twenty 2.50. No depende del editor de tableros nativo. La antigua entrada **Resumen** pasa a llamarse **Dashboards**; conserva los identificadores universales de la página y del componente para permitir la actualización sin reinstalación. Las tablas fijas de atención humana y errores técnicos dejan de ocupar espacio fuera del editor. Los objetos de conversaciones y mensajes no se alteran.

## Visor del cliente y Dashboard Studio

Los accesos directos en el menú de Twenty abren el dashboard en modo consulta, también para los administradores. El visor no muestra acciones de edición ni lee el objeto administrativo `supportSettings`. Si el enlace es inválido, el panel está archivado o el usuario no tiene acceso, se muestra un estado de no disponibilidad; nunca se sustituye por otro dashboard. El período y los filtros de exploración son temporales.

Para crear o editar, abre **Ajustes → Aplicaciones → Omnichannel Support → Abrir administración → Dashboards**. Studio comprueba el permiso Aplicaciones y los permisos efectivos de lectura y escritura de Dashboards de soporte. Las mutaciones conservan la identidad delegada y Twenty sigue aplicando los permisos de su API.

Pulsa **Vista cliente** para ver el dashboard guardado o el borrador sin controles de administración. La vista previa usa el mismo visor, con filtros temporales independientes; no guarda, publica ni suplanta a otro usuario. Regresa con **Volver a Studio**. Para comprobar restricciones de datos específicas del cliente, utiliza una sesión real de su rol.

Los dashboards antiguos que aún estén en Ajustes de soporte deben migrarse desde Studio antes de abrirlos con el visor. No se eliminan los originales. Copia el enlace de consulta desde Studio después de guardar; se resuelve la página instalada en el workspace, no la URL de administración. También puedes pulsar **Publicar en menú** desde Studio para elegir el nombre y un icono, actualizar un acceso gestionado o retirarlo sin borrar el dashboard.

## Primer acceso y uso

Abre **Administración Omnichannel → Dashboards**. Elige **Crear dashboard** para empezar en blanco o **Crear visión general** para usar el diseño de ejemplo. En **Editar diseño → Añadir widget**, elige el objeto y pulsa el tipo de gráfico. El widget aparece con datos en el lienzo. Pulsa su título para cambiar el cálculo, el estilo o la posición.

En [Organizar widgets](DASHBOARD_STUDIO.md#organizar-widgets) puedes intercambiar dos tarjetas, mover filas enteras o previsualizar un ajuste automático. En escritorio puedes mover una tarjeta por el asa y arrastrar su esquina para ajustar el tamaño. Las flechas permiten hacer lo mismo con el teclado. En móvil usa **Subir** y **Bajar** para ordenar. La esquina de cada tarjeta ofrece cuatro [tamaños adaptados al tipo de widget](DASHBOARD_STUDIO.md#tamaños-y-pantallas) que ajustan la anchura y la altura juntas. **Ajuste preciso** abre las coordenadas y dimensiones. **Guardar cambios** confirma el borrador. **Salir** pide confirmación si hay cambios pendientes. **Opciones** contiene los comandos de administración, incluidos duplicar, archivar, importar y publicar.

En el inspector de **Datos**, usa el selector **Objeto de Twenty**. Puedes usar Conversaciones, Mensajes, Personas, Empresas y otros objetos activos y visibles para tu rol, incluidos los personalizados. El selector muestra las etiquetas de campo de Twenty y ofrece campos compatibles para cada cálculo, filtro, fecha o agrupación. Cada widget usa un objeto, por lo que puedes reunir distintas fuentes en el mismo dashboard.

En **Filtros del widget**, elige el campo, **Incluir** o **Excluir** y el valor. Por ejemplo, **Automatización → Excluir → Total** deja fuera las conversaciones con automatización total. Los registros deben cumplir todas las condiciones activas. Puedes editar o quitar cualquiera de los cinco filtros de cada widget. Una exclusión también admite registros con el campo vacío.

Por ejemplo, crea un gráfico de barras, selecciona **Conversaciones** y agrupa por **Etiquetas propias**. Cada etiqueta forma su propio grupo. Una conversación con dos etiquetas cuenta en ambos grupos. Si quieres mostrar solo conversaciones con una etiqueta concreta, usa ese mismo campo como filtro y escribe el valor completo. El cálculo de porcentaje indica qué proporción de registros coincide con un valor dentro del conjunto filtrado. El comparador muestra el período anterior con igual duración en la zona horaria del navegador.

El selector principal dispone de Hoy, Ayer, últimos 7/30/90 días, mes actual, mes anterior, todo y rango personalizado. La elección de fecha fuera del editor es temporal; en modo edición se guarda junto con el dashboard. Un widget puede sobrescribir el período por defecto.

**Copiar plantilla** omite filtros, valores de porcentaje y URLs; revisa títulos y textos antes de compartir. **Importar** comprueba el catálogo de destino y permite reasignar objetos y campos. **Copiar JSON** exporta la configuración completa; **Importar** admite esquema 2 (sin coordenadas) y esquema 3 (con coordenadas). No se exportan conversaciones ni credenciales. Antes de volver a una versión anterior a Studio posicional, exporta una copia: los binarios antiguos no preservan las coordenadas nuevas.

## Arquitectura y datos

Al importar, cada campo de origen conserva su asignación aunque su nombre coincida con el de otro campo en destino. Si dos dimensiones acaban en el mismo campo, Studio permite corregir la correspondencia antes de continuar. Para un porcentaje basado en una lista de opciones, elige el valor equivalente cuando el código de origen falte en el destino.

El límite de guardado es de 45.000 caracteres para la definición compacta. Studio también admite las copias con sangría de versiones anteriores. Si las coordenadas añadidas a un diseño antiguo o el nuevo título dejan el borrador por encima del límite, puedes reducirlo antes de guardar.

Los dashboards se guardan en `supportDashboards`, con una ruta de migración para registros antiguos de `supportSettings`. La app consulta los metadatos del workspace y los permisos del usuario para ofrecer los objetos y campos disponibles. Cada lectura de datos usa la sesión delegada del usuario y solicita las columnas que necesita el widget. Se pueden usar campos de texto, selección, arrays, fechas, números, booleanos y algunas relaciones y campos compuestos. El catálogo excluye objetos del sistema, configuración interna de Omnichannel y campos sensibles.

El visor carga los dashboards publicados y consulta los permisos en paralelo. Deja de pedir páginas de metadatos cuando ha localizado todas las fuentes del dashboard. Studio necesita el catálogo completo para editar y también consulta las definiciones antiguas. El visor comparte los cálculos idénticos durante la misma carga y procesa hasta tres planes de agregación en paralelo. Al cambiar de período descarta las respuestas anteriores.

El motor utiliza las agregaciones nativas de Twenty para recuentos, medias y agrupaciones compatibles, incluidas las series de recuento por día o mes. Cuando una consulta necesita leer registros, los carga en páginas de 60, o de hasta 200 si las columnas son ligeras, con un máximo de 3.000 por fuente. Si los registros disponibles superan ese límite, el widget muestra un aviso de datos incompletos. Los gráficos son SVG/CSS sin librerías externas, preparados para el renderer aislado del SDK de Twenty 2.50. El diseño incluye ejes con escala, marcas temporales y detalles por punto en series, barras con leyenda numérica, horas agrupadas en 24 columnas, donuts con porcentajes y categoría «Otros», estados vacíos e indicadores de carga. Se evita introducir ECharts, d3 o Gridstack porque dependen de capacidades de DOM que no proporciona de forma general un Front Component. Las métricas actuales son cortes basados en campos de cada objeto, no historiales de cambios de estado.

El período usa la fecha especificada en cada widget. Por ejemplo, `createdAt` agrupa conversaciones creadas, `firstMessageAt` conversaciones iniciadas, `lastMessageAt` actividad más reciente y `resolvedAt` resoluciones. El idioma de una llamada solamente se representa si llega en el campo que realmente almacena Omnichannel. Si no hay datos se muestra vacío o cero según el cálculo, y los errores de REST se distinguen de ambos estados.

## Límites actuales y próximos pasos

- **Consejo de navegación:** copia la ruta interna que comienza por `/page/`. Twenty reconoce estas rutas como navegación de la propia aplicación; una URL absoluta de otro sitio se trata como enlace externo.
- **Accesos individuales:** guarda el dashboard y pulsa **Publicar en menú**. El gestor resuelve el ID real de la página de consulta, comprueba el permiso `LAYOUTS`, detecta destinos compartidos duplicados y permite elegir un icono nativo. Publica en la raíz del workspace. No modifica accesos personales, manuales o de terceros. Los accesos archivados no se retiran implícitamente: retíralos primero si ya no los necesitas. También puedes copiar el enlace para añadirlo manualmente.
- Un gesto ocupa un paso de historial. **Deshacer** y **Rehacer** mantienen hasta 50 operaciones.
- La configuración se comparte por workspace. Los permisos detallados para compartir dashboards con individuos o equipos y una autoría auditable no están implementados.
- Las series temporales y las operaciones multivalor que requieren lectura local siguen sujetas al límite de 3.000 registros por fuente. El manual de Dashboard Studio detalla qué consultas se resuelven en el servidor.
- No se realizan cambios sobre los datos de negocio ni se instalan automatismos de actualización externa.

## Qué cambia en esta actualización

La nueva experiencia de gráficos y editor se aplica a los dashboards existentes sin migración de objetos de Twenty. No se alteran las fuentes, filtros, períodos ni UUID de navegación que usa Twenty 2.50. Los toggles del gestor de FAQs se guardan con actualizaciones optimistas por tarjeta, conservando el scroll, los filtros activos y las respuestas desplegadas. Si falla la API, solo esa tarjeta recupera el estado anterior y aparece el error, sin volver a cargar las 107 (o más) FAQs del workspace.


## Administración a página completa

Desde **Ajustes → Aplicaciones → Omnichannel Support**, pulsa **Abrir administración**. El editor se abre en una página de ancho completo de Twenty, con cuadrícula adaptable y pestañas para dashboards, FAQs, canales, políticas y accesos. La página requiere el permiso de gestión de aplicaciones del workspace.

## Gestor de accesos compartidos

En **Administración Omnichannel → Accesos**, usa **Renombrar** junto a una página o un enlace de Omnichannel para cambiar su nombre en el menú. El cambio conserva el destino y la carpeta. Cuando el nombre viene de una vista o tabla nativa de Twenty, usa **Crear acceso con nombre** para añadir un enlace con el nombre elegido y el mismo destino. La vista original se conserva. La gestión de accesos compartidos requiere el permiso de diseños (`LAYOUTS`) de Twenty.

Para añadir un dashboard concreto, usa **Publicar en menú** desde Studio. También puedes copiar su enlace interno y pegarlo en **Publicar acceso a un dashboard** en Accesos. El selector permite elegir un icono o conservar el actual. El gestor guarda `omniShortcut=managed-v1` para reconocer los enlaces de dashboard que crea. Retirar un acceso conserva el dashboard y sus registros.

Antes de desplegar una actualización, comprueba en una instancia Twenty 2.50 que un administrador puede crear, abrir, renombrar y retirar un acceso, y que un usuario de atención puede abrirlo con sus permisos habituales.

## Resolución de problemas

Si no se carga la lista, revisa los permisos de `supportDashboards`. Si un objeto o campo desaparece del editor, comprueba sus permisos y que esté activo en el modelo de datos de Twenty. Los widgets que superan el límite de lectura de 3.000 registros muestran un aviso de datos incompletos.

## Pruebas

`corepack yarn check` comprueba esquema, TypeScript y compilación del SDK; `corepack yarn test` verifica el motor de fechas, filtros, ratios, configuraciones e importación. El workflow CI ejecuta ambos comandos antes de la publicación.


## Compatibilidad del layout y actualización

El layout es compatible con los registros anteriores: las definiciones sin posición se distribuyen en filas de forma determinista; al guardar en Studio se añaden coordenadas opcionales por widget. Se conservan las dimensiones, IDs, fuentes y filtros y la clave `omnichannel.dashboard.v2.<id>`. Las exportaciones sin coordenadas permanecen en esquema 2, las que contienen coordenadas usan esquema 3. La migración de `supportSettings` a `supportDashboards` sigue disponible y no borra los originales.

La aplicación no publica automáticamente accesos en el menú principal: los enlaces de usuario permanecen bajo control del workspace. La gestión de accesos respeta el permiso LAYOUTS. Un enlace compartido no es una autorización independiente por dashboard: los permisos sobre los registros y campos de Twenty siguen siendo necesarios.


## Acceso por roles y migración desde la beta

Los dashboards nuevos se guardan en el objeto `supportDashboards`, independiente de `supportSettings`. Para que los usuarios no Admin puedan visualizarlos, concede a sus roles de Twenty permiso de lectura sobre **Dashboards de soporte** y los objetos de datos que alimentan sus widgets; no concedas acceso a **Ajustes de soporte** solo para usar dashboards. El editor necesita permiso de escritura sobre `supportDashboards`.

Tras actualizar desde una beta, entra con un usuario Admin en **Ajustes → Aplicaciones → Omnichannel Support → Administración Omnichannel → Dashboards** y pulsa **Migrar dashboards antiguos**. Verifica que aparece la cantidad de dashboards copiados; repetir la operación no genera duplicados. Los registros anteriores se conservan para recuperación y los nuevos prevalecen cuando ambos tengan el mismo ID. Después, comprueba un dashboard desde una cuenta Member con permisos mínimos.

## Visualización avanzada

En el inspector de Estilo puedes seleccionar paleta, límites de escala que no recortan valores, objetivo, ranking lollipop, mapa de calor por hora, líneas de cuadrícula y valores. Las barras apiladas requieren sumas no negativas de campos distintos y unidades compatibles; las series incompatibles se muestran por separado con su propia escala. El renderizador declarativo no requiere dependencias externas.
