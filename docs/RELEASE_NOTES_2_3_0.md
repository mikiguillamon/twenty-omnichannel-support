# Omnichannel Support 2.3.0

- Cada acceso del menú abre el dashboard configurado. El selector de dashboards está en Studio.
- La pestaña **Preguntas sin respuesta** muestra el total de pendientes y permite ordenar por frecuencia o por la última vez que se preguntó. Al responder, la FAQ se publica. Al confirmar el descarte, el registro pasa a la papelera de Twenty.
- La interfaz y los metadatos compatibles siguen el idioma activo de Twenty. Los idiomas disponibles son catalán, castellano e inglés. Las opciones de selección, los roles y las variables nativas que quedan fuera de los catálogos del SDK 2.50 usan el inglés base.

La actualización añade el estado `UNANSWERED` y los campos `preguntado` y `ultima` al objeto FAQ. Los flujos de n8n pueden usar estos campos para registrar y contar preguntas pendientes. [Guía de integración](https://github.com/mikiguillamon/twenty-omnichannel-support/blob/main/docs/INTEGRACION_N8N.md#registrar-preguntas-sin-respuesta)

Compatible con Twenty 2.50.x. Actualiza la instalación desde **Ajustes → Aplicaciones → Omnichannel Support** cuando el catálogo muestre la nueva versión. [Guía de actualización](https://github.com/mikiguillamon/twenty-omnichannel-support/blob/main/docs/INSTALACION.md)
