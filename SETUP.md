# Wishlist · versión 0.1

Prototipo instalable con datos locales, no una aplicación familiar privada todavía.

## Publicación de prueba
En Settings → Pages, seleccionar Deploy from a branch, main y / (root). Guardar. GitHub mostrará la URL de publicación. La interfaz incluye perfiles de ejemplo, edición de perfil, calendario, preferencias, fotos, corazones, filtros y simulación de reservas/compras. El enlace compartido abre la misma aplicación, no comparte datos. Los datos se guardan en localStorage; no introducir datos sensibles ni usar para regalos reales. Los iconos SVG y la instalación se deben probar en Android/iOS; Safari puede requerir instalación manual.

## Siguiente fase: datos compartidos
- Crear proyecto Supabase u otro backend con autenticación, invitaciones revocables y autorización por grupo.
- Separar productos de reservas/compras. Las políticas del servidor deben impedir al propietario del producto leer las reservas/compras correspondientes, incluso usando herramientas de desarrollo. Las reservas se adquirirán de forma atómica; solo el comprador podrá cancelarlas.
- Guardar fotos en almacenamiento privado con reglas de acceso por grupo. No guardar datos personales, contraseñas, fotos o claves de servicio en este repositorio público.
- Conectar frontend a backend, eliminar perfiles ficticios, verificar sincronización en dos dispositivos y privacidad del destinatario.
- Preparar cola de productos pendientes y revisión de precios con un mecanismo de exportación/importación privado, sin API de IA. Probar acceso a imágenes y escritura desde ChatGPT antes de automatizar. No incluir datos de reservas en la cola de precios.
- Registrar moneda, tienda, precio, envío, enlace, fecha de revisión y estado de identificación. Conservar fotografía original. No afirmar que una oferta es la más barata de todo Internet.

## Pruebas necesarias
Modo claro/oscuro, tamaños de letra, calendario, subida de fotos, instalación, actualización, compartir y privacidad entre cuentas reales. El prototipo no verifica identidad ni protege el estado de compras del propietario: solo lo oculta en la vista local.