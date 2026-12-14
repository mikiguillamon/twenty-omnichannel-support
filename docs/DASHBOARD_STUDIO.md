# Dashboard Studio

## Crear y editar

Abre **Ajustes → Aplicaciones → Omnichannel Support → Abrir administración → Dashboards**. Selecciona un dashboard y pulsa **Editar diseño**, o elige **Opciones → Nuevo dashboard**.

1. Pulsa **Añadir widget**. Selecciona un objeto de Twenty y una visualización en la biblioteca.
2. En **Datos**, ajusta el título, el cálculo y la agrupación. La vista previa se actualiza con los datos que puede consultar tu usuario. En pantallas estrechas puedes alternar entre **Configurar** y **Vista previa**. Las series temporales y por hora muestran el campo de fecha en el formulario principal.
3. En **Estilo**, elige la paleta y el formato de los valores. En **Tamaño y posición**, elige un tamaño o ajusta las dimensiones y la posición exactas.
4. Pulsa **Añadir al dashboard** o **Aplicar al dashboard** para llevar el widget al lienzo. **Cancelar** cierra el editor del widget y descarta sus cambios. Desde el lienzo puedes **Deshacer** o **Rehacer** la operación completa.
5. Pulsa **Guardar cambios** en el lienzo. **Vista cliente** permite consultar el borrador con los permisos de tu sesión.

En **Opciones** puedes crear, duplicar, archivar o publicar un dashboard, copiar su configuración e importar una plantilla. El JSON contiene la definición del dashboard.

## Tamaños y pantallas

Pulsa la esquina inferior de una tarjeta o abre **Tamaño y posición**. Cada tipo ofrece **Compacto**, **Medio**, **Ancho** y **Completo**. Las cifras indican columnas de escritorio por filas. Por ejemplo, **Compacto** reserva 3 × 2 para una métrica y 4 × 5 para una serie temporal. **Ajuste preciso** permite elegir medidas intermedias. Cuando las medidas son personalizadas, ninguna opción queda marcada.

Para cambiar solo la altura, arrastra la barra del borde inferior o enfócala y pulsa ↑ o ↓. Las tarjetas inferiores que necesiten espacio se desplazan durante la vista previa. Al reducir la altura, las tarjetas contiguas suben hasta encontrar otra tarjeta. También puedes usar los botones de altura o el selector de **Tamaño y posición**. La esquina permite ajustar ancho y alto a la vez. Si el nuevo ancho invade otra tarjeta, **Usar hueco libre** propone otra ubicación.

### Mover e insertar

- Arrastra el asa sobre otro widget para intercambiar posiciones. Con el ratón también puedes arrastrar el título. Cada hueco conserva su tamaño, incluso si las dos tarjetas tienen medidas distintas. Antes de soltar verás el destino y sus dimensiones.
- Para llegar a una tarjeta fuera de la vista, mantén el puntero cerca del borde superior o inferior. Vuelve hacia el centro para detener el desplazamiento. Pulsa **Esc** para cancelar.
- Para insertar un widget sin arrastrar, pulsa su asa y elige su puesto en **Posición**. Los demás avanzan o retroceden un puesto entre el origen y el destino. También puedes pulsar dos asas para intercambiar solo esas dos tarjetas.
- Con 960 px de ancho útil o más, el lienzo usa doce columnas. Suelta el widget en un hueco libre para moverlo sin cambiar sus medidas. Si aparece el nombre de una tarjeta que ocupa parte del hueco, soltar conserva el diseño.

Cada operación se deshace en un solo paso.

### Organizar widgets

Abre **Organizar widgets** para ver el diseño de escritorio a escala, incluso en el móvil. Las miniaturas identifican el tipo de gráfico. Elige una tarjeta y luego una de estas acciones.

- Pulsa un hueco marcado con **Mover aquí** para colocarla sin cambiar el tamaño.
- Pulsa otra tarjeta para intercambiar la posición y el tamaño de ambas. Cada una conserva sus datos, filtros y estilo.
- Usa **Subir fila** o **Bajar fila** para mover juntas las tarjetas que comparten esa franja. Si una tarjeta alta abarca varias líneas, se mueven como un bloque.

Para reorganizar todo el dashboard, quita la selección y pulsa **Ver ajuste por filas**. Revisa la propuesta y pulsa **Aplicar ajuste** o **Cancelar**. Cada operación se puede deshacer de una vez con **Deshacer** o **Ctrl/⌘ + Z**. Para rehacer, usa **Ctrl/⌘ + Mayús + Z**. **Listo** vuelve al lienzo. **Guardar cambios** guarda el borrador.

### Pantallas estrechas

En un lienzo más estrecho, pulsa el asa para **Subir** o **Bajar** la tarjeta. Estas acciones intercambian su posición y tamaño con la tarjeta contigua en el orden de lectura. El visor y el editor adaptan las filas al espacio disponible sin modificar las coordenadas guardadas. Desde 640 px pueden compartir fila dos widgets compatibles. Desde 360 px también caben dos métricas compactas con títulos cortos. Los gráficos anchos ocupan una fila completa. Si una gráfica tiene demasiadas columnas, desliza dentro de ella para recorrerlas sin desplazar el dashboard.

La vista previa **Lienzo** utiliza el espacio disponible para mostrar el tamaño elegido. Usa **Compacto** y **Ancho** para comprobar cómo se adapta el contenido. **Vista cliente** permite revisar el conjunto antes de guardar.

El panel usa la apariencia del espacio de trabajo desde la primera vista. Si Twenty aún no la ha enviado, verás un indicador de carga mientras llegan los datos.

Al cambiar el color principal del espacio de trabajo, los indicadores y gráficos de una sola serie lo heredan sin tener que volver a guardar los widgets. El visor solo ajusta ese color si apenas se distingue del fondo de la tarjeta. Los enlaces mantienen un contraste mayor para facilitar la lectura. Los gráficos con varias categorías o series usan la paleta y los colores elegidos directamente en el widget tienen prioridad.

## Lista de enlaces

En **Añadir widget → Lista de enlaces**, escribe un título y una URL HTTPS o ruta interna de Twenty para cada destino. Usa **Añadir enlace** para crear más entradas. Cada una tiene su propio selector de icono, color y opción **Mostrar icono**. Los enlaces se abren en una pestaña nueva desde el dashboard.

## Leer los gráficos

Las tarjetas resumen la métrica del período seleccionado. Pasa el puntero, toca o enfoca un elemento del gráfico para ver sus datos. En las series temporales y en los gráficos por hora, usa las flechas para recorrer los puntos. Escape cierra el detalle.

**Comparar** activa o desactiva el período anterior durante la consulta. En Studio puedes guardarlo por widget. Las series diarias comparan ventanas con el mismo número de días y muestran la fecha exacta de ambas observaciones. Para rangos mensuales largos, la comparación se presenta sobre el resultado agregado del período. Los datos ausentes se muestran como huecos.

Pulsa una categoría en la leyenda del anillo para resaltar el segmento. El icono de filtro aplica esa categoría al dashboard. En las barras que admiten filtros, haz clic para aplicar la categoría. En pantalla táctil, el primer toque muestra sus valores y el segundo aplica el filtro. Las clasificaciones largas se recorren por páginas. Los widgets guardados como tabla se presentan como barras.

El período y los **Filtros** del visor afectan a la sesión actual. Puedes quitar un filtro desde su etiqueta o usar **Limpiar filtros**. En Studio, usa **Amplia** o **Compacta** para comprobar cómo se lee la misma tarjeta con otro ancho.

## Respuestas únicas

Para leer comentarios o valores distintos de un campo, añade un widget **Respuestas únicas**. Elige el objeto y el campo de respuesta. La lista muestra cada respuesta con su texto completo, excluye las respuestas vacías y permite recorrer todas las páginas. El período y los filtros se configuran como en los demás widgets de datos.

## Análisis avanzado

En **Datos → Métricas**, desmarca **Mostrar operación en las etiquetas automáticas** para mostrar solo el nombre del campo, como «Puntualitat». El nombre personalizado de cada métrica se muestra tal como lo escribas.

El editor permite combinar hasta ocho métricas, agrupar por hasta cuatro dimensiones, calcular la distribución de respuestas de cada campo o reunir respuestas únicas de varios campos. Los valores ausentes se excluyen de la media y el cero se conserva. Una respuesta multivalor puede contribuir a varias categorías. Los porcentajes de distribución se calculan sobre los registros filtrados.

Las comparaciones de métricas de campos diferentes pueden mostrarse en gráficos separados, cada uno con su escala. Para apilar, elige campos con la misma unidad. El gráfico comprueba que las sumas sean completas y no negativas. La configuración admite objetivos, límites de escala, puntos de ranking y mapas de calor por hora.

Twenty ejecuta las agregaciones nativas compatibles con los permisos del usuario. La alternativa local requiere un conjunto completo de hasta 3.000 registros por fuente. Si los datos superan ese límite, el widget muestra el motivo y permite cambiar el cálculo o los filtros. Consulta la [guía de permisos, migración y datos](DASHBOARD.md).

## Referencias

La edición de un gráfico con vista previa y la gestión del espacio en el lienzo se basan en patrones de Grafana y Metabase. D3 calcula las formas y las marcas de los ejes. Twenty dibuja los gráficos mediante React en el mismo entorno que los demás componentes. [Editor de Grafana](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/panel-editor-overview/) · [Dashboards de Metabase](https://www.metabase.com/docs/latest/dashboards/introduction) · [D3 Shape](https://d3js.org/d3-shape).
