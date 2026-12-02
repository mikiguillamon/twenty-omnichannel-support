# Dashboard Studio 2.0

Desde **Ajustes → Aplicaciones → Omnichannel Support → Abrir administración → Dashboards**, crea o selecciona un dashboard y pulsa **Editar diseño**. Añade widgets desde la biblioteca. Usa el asa para moverlos, el inspector para ajustar columna, fila, anchura y altura y el historial para deshacer o rehacer. Guarda únicamente cuando estés conforme con el borrador.

**Vista cliente** utiliza el visor de consulta, también con un borrador, sin cambiar permisos ni persistirlo. Después de guardar, **Publicar en menú** permite elegir nombre e icono. **Copiar plantilla** prepara una configuración portable; **Importar** permite revisar y reasignar campos del workspace de destino. Consulta [Dashboards](DASHBOARD.md) para los permisos y las limitaciones del host.

El widget **Análisis avanzado** incorpora cuatro modos de consulta, independientes del tipo de visualización:

- Comparar métricas/preguntas: hasta ocho cálculos sobre campos diferentes (recuento, media, mínimo, máximo, suma y valores únicos).
- Agrupar por varios campos: hasta cuatro dimensiones, con una fila por combinación y una columna por métrica.
- Distribución por campo: frecuencias de las respuestas de cada pregunta, como recuento o porcentaje de registros.
- Respuestas únicas combinadas: el mismo valor original de la API se cuenta una vez por registro, aunque aparezca en varios campos. Los valores con etiquetas distintas no se fusionan por etiqueta.

Los campos Rating se convierten a números exclusivamente para métricas numéricas; se mantienen sus valores API para agrupación y filtros. Las medias excluyen nulos, incluyen ceros y no representan ausencia de respuesta como cero. Los arrays cuentan cada valor una vez por registro; una fila puede contribuir a varias combinaciones. Los porcentajes se calculan sobre todos los registros filtrados, no sobre la suma de las categorías.

El editor añade pestañas Datos, Estilo y Posición, duplicación de widgets y personalización de colores, fondo, borde, tamaño de texto, prefijos, sufijos, decimales, alineación, espaciado y otros ajustes. La visualización avanzada ofrece barras horizontales, columnas, tabla, indicadores KPI múltiples y barras o columnas agrupadas. Las series agrupadas deben compartir operación y unidad; las consultas con operaciones diferentes se muestran en tabla, salvo los KPI independientes. Cada métrica puede tener su propio color. Los gráficos incorporan una tabla de datos exactos, una escala que incluye el cero y distinción entre cero y ausencia de valor. Las líneas interrumpen el trazado cuando no hay datos calculables.

La configuración utiliza propiedades opcionales del JSON existente; los identificadores, enlaces publicados y almacenamiento no cambian. Las lecturas se mantienen en el SDK delegado y los campos se validan contra el catálogo de Twenty. El motor híbrido utiliza las agregaciones nativas de Twenty 2.50 para KPI, medias y otras métricas compatibles, agrupaciones escalares y distribuciones de campos escalares. No necesita descargar los registros para esas consultas. Verifica la cobertura completa de las agrupaciones mediante un recuento independiente. Las consultas que no tengan una equivalencia nativa segura conservan el límite de 3.000 registros por fuente; no se representan datos incompletos como agregados definitivos. Las combinaciones de alta cardinalidad tienen un límite explícito y no se truncan silenciosamente.

La versión 2.0 añade paletas, objetivos, escalas configurables sin recortar datos, ranking lollipop, mapa de calor por hora y barras apiladas compatibles. Las plantillas se pueden importar tras revisar el catálogo de destino. Sigue pendiente ampliar las agregaciones temporales nativas y las operaciones multivalor, además de verificar la experiencia visual en una instancia real. No se ha incorporado una librería gráfica externa.

## Ejecución nativa y compatibilidad

El endpoint delegado `GET /rest/{objeto}/groupBy` usa `group_by`, `aggregate` y `filter` de Twenty 2.50. Se consultan únicamente campos presentes en los metadatos de lectura del usuario; no se utilizan credenciales de aplicación ni una conexión SQL. Se conserva la semántica local de valores vacíos, incluyendo promedios que excluyen nulos, y se valida cada respuesta. Las agrupaciones de alta cardinalidad, los filtros de exclusión, los arrays y las combinaciones de varios campos de respuesta siguen utilizando el motor local cuando no se pueden resolver de forma equivalente. Los errores de autorización se muestran sin cambiar de identidad. Las solicitudes nativas idénticas se comparten dentro del lote de un dashboard, con un máximo de tres consultas de widget simultáneas. La validación en una instancia real sigue siendo necesaria.

## Exploración de dashboards

En modo de consulta, el período y los filtros adicionales son temporales. Selecciona un objeto, campo y valor en **Explorar datos**, o pulsa el nombre de una categoría de una gráfica compatible. Se aplican a todos los widgets del mismo objeto, junto con los filtros guardados; no cambian el dashboard compartido. El chip del filtro permite quitarlo. Las categorías vacías o ambiguas no ofrecen una acción que pueda seleccionar una población distinta de la visualizada.

**Registros** muestra el ámbito filtrado de un widget, con paginación, campos legibles y acceso a la ficha nativa de Twenty. La tabla de un gráfico también permite consultar una categoría concreta. Los registros con métricas vacías pueden aparecer porque pertenecen al ámbito de consulta, aunque no contribuyan a la media. Para predicados nativos compatibles, se consulta una página de registros directamente en Twenty; el resto utiliza el motor local y rechaza conjuntos incompletos. No se utilizan tokens de aplicación. **Copiar CSV** exporta las filas calculadas como datos, preserva los nulos y neutraliza fórmulas de hoja de cálculo introducidas en etiquetas.
