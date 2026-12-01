# Dashboards Omnichannel

Omnichannel incluye su propio editor de dashboards para Twenty 2.50. No depende del editor de tableros nativo. La antigua entrada **Resumen** pasa a llamarse **Dashboards**; conserva los identificadores universales de la página y del componente para permitir la actualización sin reinstalación. Las tablas fijas de atención humana y errores técnicos dejan de ocupar espacio fuera del editor. Los objetos de conversaciones y mensajes no se alteran.

## Visor del cliente y Dashboard Studio

Los accesos directos en el menú de Twenty abren el dashboard en modo consulta, también para los administradores. El visor no muestra acciones de edición ni lee el objeto administrativo `supportSettings`. Si el enlace es inválido, el panel está archivado o el usuario no tiene acceso, se muestra un estado de no disponibilidad; nunca se sustituye por otro dashboard. El período y los filtros de exploración son temporales.

Para crear o editar, abre **Ajustes → Aplicaciones → Omnichannel Support → Abrir administración → Dashboards**. Studio comprueba el permiso Aplicaciones y los permisos efectivos de lectura y escritura de Dashboards de soporte. Las mutaciones conservan la identidad delegada y Twenty sigue aplicando los permisos de su API.

Pulsa **Vista cliente** para ver el dashboard guardado o el borrador sin controles de administración. La vista previa usa el mismo visor, con filtros temporales independientes; no guarda, publica ni suplanta a otro usuario. Regresa con **Volver a Studio**. Para comprobar restricciones de datos específicas del cliente, utiliza una sesión real de su rol.

Los dashboards antiguos que aún estén en Ajustes de soporte deben migrarse desde Studio antes de abrirlos con el visor. No se eliminan los originales. Copia el enlace de consulta desde Studio después de guardar; se resuelve la página instalada en el workspace, no la URL de administración. La publicación directa con selector de iconos queda para una fase posterior.

## Primer acceso y uso

Abre **Administración Omnichannel → Dashboards** y selecciona **Crear visión general** para utilizar la plantilla inicial, o pulsa **Nuevo** para crear un dashboard vacío. En **Editar** puedes cambiar nombre y descripción, añadir widgets, reorganizarlos y definir una anchura de 3 a 12 columnas. Los widgets se pueden **reordenar arrastrando su cabecera** sobre otra tarjeta. La tarjeta de destino se resalta y el cambio se refleja en el borrador; pulsa **Guardar cambios** para persistirlo. También están disponibles los botones ←/→ y las flechas del teclado sobre el asa como alternativa accesible. Arrastra la esquina inferior derecha para cambiar anchura y altura de un widget. También puedes hacerlo desde **Configurar** mediante selectores de tamaño. El editor conserva los datos y opciones anteriores. Los dashboards v2 existentes obtienen una altura predeterminada al leerse; no cambia el identificador del dashboard, la clave de guardado ni sus enlaces. Pulsa **Guardar cambios** para persistir el diseño en el workspace. **Duplicar** crea un dashboard independiente; **Archivar** oculta la configuración, sin borrar registros de negocio.

En **Editar diseño → Configurar**, usa el selector **Objeto de Twenty**. Puedes usar Conversaciones, Mensajes, Personas, Empresas y otros objetos activos y visibles para tu rol, incluidos los personalizados. El selector muestra las etiquetas de campo de Twenty y ofrece campos compatibles para cada cálculo, filtro, fecha o agrupación. Cada widget usa un objeto, por lo que puedes reunir distintas fuentes en el mismo dashboard.

En **Filtros del widget**, elige el campo, **Incluir** o **Excluir** y el valor. Por ejemplo, **Automatización → Excluir → Total** deja fuera las conversaciones con automatización total. Los registros deben cumplir todas las condiciones activas. Puedes editar o quitar cualquiera de los cinco filtros de cada widget. Una exclusión también admite registros con el campo vacío.

Por ejemplo, crea un gráfico de barras, selecciona **Conversaciones** y agrupa por **Etiquetas propias**. Cada etiqueta forma su propio grupo. Una conversación con dos etiquetas cuenta en ambos grupos. Si quieres mostrar solo conversaciones con una etiqueta concreta, usa ese mismo campo como filtro y escribe el valor completo. El cálculo de porcentaje indica qué proporción de registros coincide con un valor dentro del conjunto filtrado. El comparador muestra el período anterior con igual duración en la zona horaria del navegador.

El selector principal dispone de Hoy, Ayer, últimos 7/30/90 días, mes actual, mes anterior, todo y rango personalizado. La elección de fecha fuera del editor es temporal; en modo edición se guarda junto con el dashboard. Un widget puede sobrescribir el período por defecto.

**Copiar JSON** exporta la configuración, e **Importar** permite crear una copia validada a partir de una exportación de esquema 2. No se exportan conversaciones ni credenciales.

## Arquitectura y datos

Los dashboards se guardan en `supportDashboards`, con una ruta de migración para registros antiguos de `supportSettings`. La app consulta los metadatos del workspace y los permisos del usuario para ofrecer los objetos y campos disponibles. Cada lectura de datos usa la sesión delegada del usuario y solicita las columnas que necesita el widget. Se pueden usar campos de texto, selección, arrays, fechas, números, booleanos y algunas relaciones y campos compuestos. El catálogo excluye objetos del sistema, configuración interna de Omnichannel y campos sensibles.

La lectura de las fuentes para gráficos se pagina con cursores, a 60 registros por página y un tope de 3.000 por fuente. Si hay más registros, **se ocultan los resultados como definitivos**, mostrando una advertencia de vista incompleta. Se evita así presentar agregados engañosos. Este límite es deliberado: para historiales grandes hay que implementar agregados del lado del servidor antes de incrementar el volumen soportado. Los gráficos son SVG/CSS sin librerías externas, preparados para el renderer aislado del SDK de Twenty 2.50. El diseño incluye ejes con escala, marcas temporales y detalles por punto en series, barras con leyenda numérica, horas agrupadas en 24 columnas, donuts con porcentajes y categoría «Otros», tablas de datos, estados sin registros y skeletons durante la carga. Se evita introducir ECharts, d3 o Gridstack porque dependen de capacidades de DOM que no proporciona de forma general un Front Component. Las métricas actuales son cortes basados en campos de cada objeto, no historiales de cambios de estado.

El período usa la fecha especificada en cada widget. Por ejemplo, `createdAt` agrupa conversaciones creadas, `firstMessageAt` conversaciones iniciadas, `lastMessageAt` actividad más reciente y `resolvedAt` resoluciones. El idioma de una llamada solamente se representa si llega en el campo que realmente almacena Omnichannel. Si no hay datos se muestra vacío o cero según el cálculo, y los errores de REST se distinguen de ambos estados.

## Límites actuales y próximos pasos

- **Consejo de navegación:** copia la ruta interna que comienza por `/page/`. Twenty reconoce estas rutas como navegación de la propia aplicación; una URL absoluta de otro sitio se trata como enlace externo.
- **Accesos individuales en la barra lateral de Twenty:** abre un dashboard y pulsa **Copiar enlace**. En el menú de Twenty utiliza la opción nativa de edición de la barra lateral para añadir un **enlace personalizado** con la URL copiada. Así puedes poner varios dashboards en la raíz, Favoritos o dentro de una carpeta según admita la versión instalada de Twenty. El destino incluye `?omniDashboard=<id>`, que la app lee para seleccionar el dashboard guardado en el workspace. **No se crean ni mueven entradas en el menú automáticamente**, porque los elementos declarados en el manifiesto de una app son estáticos y la configuración de dashboards es dinámica por workspace. Para un dashboard archivado, el enlace seguirá existiendo pero no encontrará el panel hasta que se restaure.
- **Drag & drop:** disponible en modo edición mediante eventos de puntero del renderer. Para entornos que no transmitan correctamente el puntero, el movimiento por flechas continúa disponible. La anchura se ajusta a 3, 4, 6, 8 o 12 columnas y la altura a 2–12 filas mediante el tirador de esquina o los selectores; no se introducen dependencias de DOM que puedan romper la app. La edición incorpora un tirador en la esquina inferior derecha para redimensionar alto y ancho, ajustándose a tamaños discretos de la cuadrícula. La configuración lateral también ofrece selectores de tamaño como alternativa accesible. Los widgets se reordenan arrastrando su cabecera; los botones de ordenación y tamaño desaparecen de cada tarjeta.
- La configuración se comparte por workspace. Los permisos detallados para compartir dashboards con individuos o equipos y una autoría auditable no están implementados.
- Para series muy largas, comparaciones con el período anterior y grandes datasets es necesario un endpoint de agregación seguro en el servidor. El motor actual trabaja con lecturas paginadas y un límite estricto.
- No se realizan cambios sobre los datos de negocio ni se instalan automatismos de actualización externa.

## Qué cambia en esta actualización

La nueva experiencia de gráficos y editor se aplica a los dashboards existentes sin migración de esquema. No se alteran las fuentes, filtros, períodos ni UUID de navegación que usa Twenty 2.50. Los toggles del gestor de FAQs se guardan con actualizaciones optimistas por tarjeta, conservando el scroll, los filtros activos y las respuestas desplegadas. Si falla la API, solo esa tarjeta recupera el estado anterior y aparece el error, sin volver a cargar las 107 (o más) FAQs del workspace.


## Administración a página completa

Desde **Ajustes → Aplicaciones → Omnichannel Support**, pulsa **Abrir administración**. El editor se abre en una página de ancho completo de Twenty, con cuadrícula adaptable y pestañas para dashboards, FAQs, canales, políticas y accesos. La página requiere el permiso de gestión de aplicaciones del workspace.

## Gestor de accesos compartidos

En **Administración Omnichannel → Accesos**, usa **Renombrar** junto a una página o un enlace de Omnichannel para cambiar su nombre en el menú. El cambio conserva el destino y la carpeta. Cuando el nombre viene de una vista o tabla nativa de Twenty, usa **Crear acceso con nombre** para añadir un enlace con el nombre elegido y el mismo destino. La vista original se conserva. La gestión de accesos compartidos requiere el permiso de diseños (`LAYOUTS`) de Twenty.

Para añadir un dashboard concreto, copia su enlace interno y pégalo en **Publicar acceso a un dashboard**. El gestor guarda `omniShortcut=managed-v1` para reconocer los enlaces de dashboard que crea. Retirar un acceso conserva el dashboard y sus registros.

Antes de desplegar una actualización, comprueba en una instancia Twenty 2.50 que un administrador puede crear, abrir, renombrar y retirar un acceso, y que un usuario de atención puede abrirlo con sus permisos habituales.

## Resolución de problemas

Si no se carga la lista, revisa los permisos de `supportDashboards`. Si un objeto o campo desaparece del editor, comprueba sus permisos y que esté activo en el modelo de datos de Twenty. Los widgets que superan el límite de lectura de 3.000 registros muestran un aviso de datos incompletos.

## Pruebas

`corepack yarn check` comprueba esquema, TypeScript y compilación del SDK; `corepack yarn test` verifica el motor de fechas, filtros, ratios, configuraciones e importación. El workflow CI ejecuta ambos comandos antes de la publicación.


## Preparación de la versión 1.0.0

El nuevo layout bidimensional es **compatible con los registros existentes**. Se añade el campo opcional `height` a la representación de cada widget; las versiones anteriores sin ese campo se normalizan al cargarse y conservan su identificador y filtros. La clave `omnichannel.dashboard.v2.<id>` y la estructura exportada de esquema 2 no cambian. La versión 1.0.0 utiliza el nuevo objeto `supportDashboards` y permite copiar los registros heredados desde `supportSettings` mediante la acción **Migrar dashboards antiguos** en el centro de administración. Los originales no se borran: esta migración es repetible y conserva los IDs.

La aplicación no publica automáticamente accesos en el menú principal: los enlaces de usuario permanecen bajo control del workspace. Un futuro aislamiento administrativo debe preservar esos enlaces y comprobar en Twenty el control de visibilidad por rol, que no está presente en el manifiesto de navegación del SDK 2.50.


## Acceso por roles y migración desde la beta

Los dashboards nuevos se guardan en el objeto `supportDashboards`, independiente de `supportSettings`. Para que los usuarios no Admin puedan visualizarlos, concede a sus roles de Twenty permiso de lectura sobre **Dashboards de soporte** y los objetos de datos que alimentan sus widgets; no concedas acceso a **Ajustes de soporte** solo para usar dashboards. El editor necesita permiso de escritura sobre `supportDashboards`.

Tras actualizar desde una beta, entra con un usuario Admin en **Ajustes → Aplicaciones → Omnichannel Support → Administración Omnichannel → Dashboards** y pulsa **Migrar dashboards antiguos**. Verifica que aparece la cantidad de dashboards copiados; repetir la operación no genera duplicados. Los registros anteriores se conservan para recuperación y los nuevos prevalecen cuando ambos tengan el mismo ID. Después, comprueba un dashboard desde una cuenta Member con permisos mínimos.
