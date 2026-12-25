# Wishlist

Aplicación familiar instalable, con GitHub Pages para la interfaz y una hoja privada de Google Sheets para los datos. No usa una API de IA de pago.

## Activar la versión compartida

La aplicación de GitHub Pages sigue en modo de demostración hasta que `config.js` contiene la URL del servicio. No usar la demostración para regalos reales. Los datos locales existentes no se sincronizan automáticamente.

1. Abrir la hoja privada **Wishlist — base de datos** de Google Drive. Debe estar junto a la carpeta privada **Fotografías**.
2. Desde la hoja, abrir **Extensiones → Apps Script**. Copiar todo el archivo [backend/Code.gs](backend/Code.gs), reemplazar el código inicial y guardar el proyecto.
3. Seleccionar la función `inicializarWishlist` en la lista de funciones y pulsar **Ejecutar**. Autorizar los permisos de Sheets y Drive para el proyecto propio. El registro de ejecución muestra una invitación privada inicial de un solo uso, válida siete días. Guardarla de forma privada: no subirla a GitHub.
4. Pulsar **Implementar → Nueva implementación → Aplicación web**. Elegir **Ejecutar como: yo** y **Quién tiene acceso: cualquiera**. Esto permite que familiares sin cuenta Google utilicen el servicio; la aplicación web valida el código personal para todas las operaciones privadas y requiere una invitación válida para registrarse. No compartir públicamente la hoja ni la carpeta.
5. Copiar la URL de implementación que termina en `/exec` y entregarla al mantenedor para introducirla en `config.js`. Es una URL pública de servicio, no un código personal. No publicar los ID de la hoja, fotografías, códigos ni secretos.
6. Probar primero la conexión desde GitHub Pages y comprobar que el acceso sin token no devuelve datos. Abrir la invitación inicial una única vez, crear el perfil y guardar el código personal en un lugar privado. Desde Perfil → Compartir se crean nuevas invitaciones de un uso. El código personal sirve para entrar en otros dispositivos; nunca compartirlo como invitación.

Si una implementación existente se modifica, crear una versión nueva de la misma implementación. Probar la URL `/exec`, no la de desarrollo `/dev`. Si cambian las rutas de archivos en la PWA, incrementar la versión de caché y de los recursos.

## Datos privados

La hoja tiene cinco pestañas: Productos, Usuarios, Reservas, Cumpleaños e Invitaciones. Los encabezados de la primera fila son parte del contrato de datos; no renombrarlos ni alterar su orden.

- No compartir el archivo ni la carpeta con los miembros: acceden solo mediante la app. La cuenta propietaria de Drive conserva acceso administrativo a todos los datos, incluidas las reservas.
- El servicio comprueba identidad y propietarios en el servidor. El estado de reserva o compra no se devuelve al dueño del producto, ni siquiera en la respuesta de red. Las reservas se modifican bajo un bloqueo del servidor. El comprador puede cancelar su propio estado.
- El código personal de cada usuario y el de cada invitación se registran como hashes; los códigos originales solo están en el navegador o en el enlace autorizado. Para revocar manualmente un acceso, el propietario cambia `activo` a FALSE en Usuarios. Para invalidar una invitación no usada, modifica `caduca` a una fecha vencida.
- Cada foto se guarda como archivo privado original (JPG, PNG, GIF o WebP; máximo 8 MB). Se sirve solo tras validar una cuenta activa. Al eliminar un producto se oculta de la lista; la foto queda archivada en Drive hasta que el propietario decida retirarla.
- Preferencias visuales se guardan por dispositivo. Los datos familiares se leen del servidor al entrar y al volver a la aplicación. No se almacenan las listas compartidas en localStorage.

## Revisión de precios desde ChatGPT

Leer únicamente Productos, omitiendo los registros con `eliminado` verdadero. Consultar las fotos por `foto_id` en Drive sin tocar las reservas. Para cada identificación confirmada, comparar ofertas apropiadas, disponibilidad y envío a España; no sustituir la foto ni sobrescribir el nombre, los detalles o el enlace original de los usuarios sin permiso. Actualizar solo `precio_eur`, `enlace_oferta`, `tienda`, `envio_eur`, `fecha_revision` y `estado_revision`. Si no hay identificación segura, no inventar un precio. Usar un precio correspondiente a una oferta real, no afirmar que es la más barata de todo Internet. Registrar el envío como desconocido si no consta.

## Comprobaciones antes de compartir con la familia

Ejecutar `node backend/test.cjs` para la prueba local con servicios simulados. Falta validar en la implementación real: registro de dos cuentas distintas, concurrencia de reservas, aislamiento del estado de compras en respuesta de red, fotografía privada, actualizaciones de precio, calendario, configuración y PWA en móviles. Verificar que la llamada POST desde el dominio de GitHub Pages funciona con la implementación de Apps Script y su política de origen cruzado. No se ha verificado todavía la integración real ni la instalación.
