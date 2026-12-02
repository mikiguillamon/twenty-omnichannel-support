# Dashboard Studio

## Crear y editar

Abre **Ajustes → Aplicaciones → Omnichannel Support → Abrir administración → Dashboards**. Pulsa **Editar diseño** y **Añadir widget**. La biblioteca sugiere un objeto del dashboard actual. Puedes cambiarlo antes de pulsar el tipo de gráfico. El widget aparece en el lienzo y su inspector se abre con los datos ya configurados.

- En **Datos** puedes cambiar el título, objeto, cálculo y agrupación. Despliega **Período y comparación** o **Filtros del widget** para limitar la consulta.
- En **Estilo** se muestran los controles correspondientes al gráfico. Puedes personalizar la paleta, los colores y el formato de los valores.
- En escritorio, arrastra el asa para mover una tarjeta y su esquina inferior para cambiar el tamaño. Las flechas actúan sobre el asa que tenga el foco. En móvil, pulsa el asa y elige **Antes** o **Después**. La esquina ofrece cuatro anchos y controles de altura. **Ajuste preciso** abre la pestaña **Posición**.
- **Vista cliente** permite consultar el borrador con los permisos de la sesión. **Volver a Studio** recupera la edición. Pulsa **Guardar cambios** para compartir el resultado. **Salir** permite descartar el borrador.
- Desde **Opciones** puedes crear, duplicar, archivar o publicar un dashboard, copiar su configuración e importar una plantilla. El JSON contiene la definición del dashboard.

## Leer los gráficos

Las barras permiten comparar categorías, las líneas y las áreas muestran la evolución por fecha y el anillo representa partes de un total. En el anillo puedes desplegar las categorías agrupadas en «Otros». **Consultar punto** permite leer valores exactos en las series temporales y las columnas horarias. Las clasificaciones largas se pueden recorrer por páginas. Los widgets guardados como tabla se presentan como barras.

El período y los **Filtros** del visor afectan a la sesión actual. Pulsa una categoría de una gráfica compatible para filtrar los demás widgets del mismo objeto. Puedes quitar el filtro desde su etiqueta o usar **Limpiar filtros**.

## Análisis avanzado

El editor permite combinar hasta ocho métricas, agrupar por hasta cuatro dimensiones, calcular la distribución de respuestas de cada campo o reunir respuestas únicas de varios campos. Los valores ausentes se excluyen de la media y el cero se conserva. Una respuesta multivalor puede contribuir a varias categorías. Los porcentajes de distribución se calculan sobre los registros filtrados.

Las comparaciones de métricas de campos diferentes pueden mostrarse en gráficos separados, cada uno con su escala. Para apilar, elige campos con la misma unidad. El gráfico comprueba que las sumas sean completas y no negativas. La configuración admite objetivos, límites de escala, puntos de ranking y mapas de calor por hora.

Twenty ejecuta las agregaciones nativas compatibles con los permisos del usuario. La alternativa local requiere un conjunto completo de hasta 3.000 registros por fuente. Si los datos superan ese límite, el widget muestra el motivo y permite cambiar el cálculo o los filtros. Consulta la [guía de permisos, migración y datos](DASHBOARD.md).

## Decisiones de diseño

En la 2.0.0, al abrir el inspector en una ventana de 1440 px, el lienzo pasaba a dos columnas y perdía el ajuste de tamaño por puntero. Studio conserva la cuadrícula durante la edición de escritorio. Los controles de administración se agrupan en **Opciones** y los del widget aparecen al seleccionarlo. La edición directa y la configuración contextual siguen patrones de [Metabase](https://www.metabase.com/docs/latest/dashboards/introduction) y [Grafana](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/panel-editor-overview/).

El diseño responde al ancho disponible dentro de Twenty. En una pantalla estrecha se conserva el orden de lectura, con tarjetas de una columna y controles de posición y tamaño accesibles por toque. El criterio de diseñar una composición específica para el teléfono se recoge también en la [guía de Tableau](https://help.tableau.com/current/pro/desktop/en-us/dashboards_dsd_create.htm).
