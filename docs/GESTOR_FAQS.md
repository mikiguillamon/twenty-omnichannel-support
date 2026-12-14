# Gestor visual de FAQs

El acceso publicado **FAQs**, o la sección FAQs de Administración Omnichannel, abre un listado visual de preguntas frecuentes con tarjetas, agrupación por categoría y un editor de contenido en el panel lateral nativo de Twenty. **FAQs (tabla)** mantiene el acceso al listado de registros original de Twenty y sus vistas guardadas.

## Uso diario

1. Abre **FAQs** desde administración o desde un acceso publicado. El encabezado muestra el total, las publicadas y los borradores.
2. Busca por pregunta, respuesta o variantes. Combina la búsqueda con Estado, Categoría, Idioma, Alcance y etiquetas. Usa Vista compacta para leer más tarjetas a la vez o Restablecer filtros para volver al listado inicial. Las FAQs archivadas quedan ocultas en el filtro inicial, pero puedes mostrarlas.
3. Usa **Nueva FAQ** o el icono del lápiz. Se abre el editor en el panel lateral nativo (sin desplazar las tarjetas). El formulario principal tiene categoría, idioma, estado, pregunta y respuesta. **Mostrar opciones avanzadas** ofrece alcance, variantes, etiquetas y URL de referencia sin ocultar ni sobrescribir datos durante una edición.
4. Guarda la FAQ en el panel. Twenty confirma el cambio y cierra el panel. Pulsa **Actualizar** en el gestor para recargar datos conservando tus filtros.
5. Usa el interruptor **Activa** para publicar o devolver a borrador. El icono de archivo pide confirmación, conserva el registro y permite restaurarlo desde el filtro Archivadas. Las FAQs archivadas requieren restauración antes de activarlas.

## Cómo funciona

El frontend usa el SDK de Twenty 2.50: una página \`STANDALONE_PAGE\`, un widget \`FRONT_COMPONENT\` y \`RestApiClient()\` con la sesión del usuario. Nunca usa \`runAs: 'application'\` para administración. Los permisos de lectura y escritura se comprueban en Twenty. No almacena tokens ni reproduce registros en otra base de datos.

### Asignar varias categorías

En el editor de una FAQ, en una pregunta pendiente o en **Conversaciones → Categorías**, escribe un nombre y pulsa Intro o **Añadir**. Puedes elegir una coincidencia o abrir **Todas las categorías**. Al guardar se crean los nombres nuevos y se reutilizan los existentes. La primera categoría es la principal. Usa la flecha ↑ para cambiarla o × para quitar un vínculo. Quitar una categoría de una ficha conserva la categoría en el catálogo.

El filtro de categoría encuentra tanto la principal como las secundarias. Las FAQ se agrupan por la principal para que aparezcan una sola vez. Las fichas anteriores conservan la relación `categoryId` y los mismos registros de `supportCategories`. Las secundarias se guardan en `additionalCategoryIds`. La actualización añade el campo vacío, sin copiar, renombrar ni borrar categorías. La tabla nativa de Twenty mantiene la relación principal.

### Importar desde Excel, CSV o una hoja de cálculo

1. Pulsa **Importar FAQ**. Selecciona un archivo `.xlsx`, `.csv`, `.tsv` o `.txt`, o pega celdas y pulsa **Revisar celdas pegadas**. Para libros antiguos `.xls`, guarda como `.xlsx` o pega las celdas.
2. Elige la hoja y comprueba si la primera fila contiene encabezados. Revisa las columnas detectadas. Solo se exige la pregunta. Puedes asignar respuesta, categorías, alcances, idioma, variantes, etiquetas propias, URL de referencia HTTPS y responsable de revisión.
3. En una celda puedes separar categorías o alcances con una coma o `|`. La primera categoría será la principal. Puedes dar categorías a las filas sin valor y elegir el idioma predeterminado. Sin columna de alcances se aplica el valor elegido, inicialmente `GENERAL`. Si asignas una columna, las celdas vacías mantienen la FAQ sin alcance y los bots no la encontrarán.
4. Revisa los totales y las filas omitidas antes de confirmar. Las preguntas con respuesta quedan en borrador salvo que marques **Publicar ahora las FAQ con respuesta**. Las que no tengan respuesta aparecen en **Preguntas sin respuesta**. Al responderlas se conservan los alcances y demás datos importados.
5. Pulsa **Importar**. El gestor guarda una fila cada vez. Si detienes el proceso o se produce un error, las filas ya confirmadas se conservan. Vuelve al gestor y actualiza antes de repetir la importación.

Ejemplo CSV con separador de punto y coma

```csv
Pregunta;Respuesta;Categorías;Alcances;Idioma
¿Cómo devuelvo un pedido?;Trae el pedido a la tienda.;Pedidos|Cambios;GENERAL;ES
¿Cuánto tarda el reembolso?;;Cambios|Pagos;GENERAL;ES
```

La vista previa omite filas incorrectas y preguntas repetidas por texto normalizado, idioma y conjunto de alcances, incluidas las ya cargadas en el gestor. El proceso no sobrescribe las FAQ existentes. El archivo se lee localmente. El límite es de 4 MB, 100 columnas y 1000 filas de datos. El gestor carga mediante cursores hasta 3000 FAQ y 3000 categorías. Si se supera el límite de lectura se indica en pantalla.

La búsqueda `POST /s/omnichannel/v1/faqs/search` permite filtrar con `categoryIds` y sigue ofreciendo únicamente respuestas publicadas dentro del alcance solicitado.

## Limitaciones de Twenty 2.50

Los formularios de creación y edición de FAQ se abren en el **panel lateral nativo de Twenty**, mediante `openSidePanelPage` y `SidePanelPages.ViewFrontComponent`. La confirmación de archivo sigue utilizando el modal gestionado por el host. La tabla nativa sigue siendo la opción para operaciones masivas y ajustes de columnas. Las FAQ nuevas del editor se crean como borrador con el idioma de la interfaz y el alcance GENERAL modificable.

## Actualización

La beta.23 corrige la actualización de navegación rechazada por Twenty 2.50. Conserva la entrada de menú original como OBJETO y crea otra para la página visual. No necesitas desinstalar Omnichannel Support. La beta.22 solo añadía interfaz, navegación, pruebas y documentación: los UUID universales y el modelo de datos permanecen sin cambios. Actualiza la app instalada desde el Marketplace sin desinstalarla, y comprueba primero con un workspace de pruebas. La publicación del paquete en npm y la sincronización del Marketplace son procesos distintos.
