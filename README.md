# Web de fotos de la boda

## 1. Backend (con la cuenta de Google de los novios)
1. Entra en https://script.google.com y crea un **Nuevo proyecto**.
2. Pega `apps-script/Code.gs` y cambia `CAMBIAME` por un código (ej. `flores482`). Guarda.
3. Elige la función `configurar` y pulsa **Ejecutar**. Autoriza. Si sale "Google no ha verificado esta app": Configuración avanzada → Ir al proyecto (es tu propio script).
4. **Implementar → Nueva implementación → Aplicación web**.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** (NO "cualquier usuario con cuenta de Google")
5. Copia la URL que termina en `/exec` y pégala en `config.js`.

Si cambias el código después: Implementar → Gestionar implementaciones → editar → **Nueva versión** (así la URL no cambia).

No compartas la carpeta con "cualquiera con el enlace". Si el otro novio usa otra cuenta, compártela solo con su correo.

## 2. Publicar en GitHub Pages
1. Crea un repositorio (ej. `boda`) y sube `index.html`, `styles.css`, `app.js` y `config.js`.
2. Settings → Pages → Deploy from a branch → `main` / `(root)`.
3. El enlace del QR es: `https://TUUSUARIO.github.io/boda/?c=flores482`

Genera un QR **estático** (que contenga ese enlace directamente, sin redirecciones que puedan caducar).

## 3. Pruebas antes de imprimir
- [ ] iPhone (Safari): una foto de cámara y varias de galería (10 o más).
- [ ] Android (Chrome): cámara y galería.
- [ ] Abrir el enlace desde WhatsApp e Instagram.
- [ ] Con datos móviles, sin wifi.
- [ ] Modo avión a mitad de subida: debe aparecer "Reintentar", sin duplicados.
- [ ] Comparar tamaño y resolución del original con la copia en Drive.
- [ ] Enlace sin `?c=`: debe rechazar la subida.
- [ ] Privacidad: en una ventana de incógnito, abrir la URL `/exec` (solo responde `{"ok":false}`) y el enlace de la carpeta (debe pedir acceso).
- [ ] Escanear el QR ya impreso, a tamaño real y con poca luz.
