# 🚀 Despliegue en Netlify - Amaristo

## 📋 Requisitos previos

1. Cuenta en [Netlify](https://www.netlify.com/) (gratis)
2. Cuenta en [GitHub](https://github.com/) (gratis)
3. Git instalado en tu computadora

---

## 🔧 Pasos para desplegar

### 1️⃣ Subir tu código a GitHub

```bash
# Inicializar Git (si no lo has hecho)
git init

# Agregar todos los archivos
git add .

# Hacer el primer commit
git commit -m "Preparar proyecto para Netlify"

# Crear un nuevo repositorio en GitHub (hazlo desde github.com)
# Luego conecta tu repositorio local:
git remote add origin https://github.com/TU_USUARIO/amaristo.git
git branch -M main
git push -u origin main
```

### 2️⃣ Conectar con Netlify

1. Ve a [https://app.netlify.com/](https://app.netlify.com/)
2. Haz clic en **"Add new site"** → **"Import an existing project"**
3. Selecciona **GitHub** y autoriza el acceso
4. Busca y selecciona tu repositorio **"amaristo"**

### 3️⃣ Configurar el build en Netlify

Netlify debería detectar automáticamente la configuración del archivo `netlify.toml`, pero verifica que tenga:

- **Base directory:** `apps/web`
- **Build command:** `npm run build`
- **Publish directory:** `apps/web/dist`

### 4️⃣ Desplegar

1. Haz clic en **"Deploy site"**
2. Espera 2-3 minutos mientras Netlify construye tu aplicación
3. ¡Listo! 🎉 Tu sitio estará disponible en una URL como: `https://nombre-random-123.netlify.app`

---

## 🎨 Personalizar el dominio

Puedes cambiar la URL en:
- **Site settings** → **Site details** → **Change site name**
- Ejemplo: `amaristo-licoreria.netlify.app`

O conectar tu propio dominio:
- **Domain settings** → **Add custom domain**

---

## 🔄 Actualizaciones automáticas

Cada vez que hagas `git push` a tu repositorio de GitHub, Netlify automáticamente:
1. ✅ Detecta los cambios
2. ✅ Hace el build
3. ✅ Despliega la nueva versión

---

## 📊 ¿Qué funciona y qué no?

### ✅ **FUNCIONA (100% del frontend):**
- Dashboard con métricas
- Gestión de clientes
- Cotizador completo
- Registro de ventas
- Control de inventario
- Reportes y gráficos
- Alertas de stock
- Base de datos local (IndexedDB)

### ❌ **NO FUNCIONA (requiere backend):**
- Envío de mensajes por WhatsApp
- Generación de PDFs desde el servidor

**Nota:** Los datos se guardan en el navegador del usuario (IndexedDB). Si borra los datos del navegador, perderá la información.

---

## 🛠️ Comandos útiles

```bash
# Ver el sitio localmente antes de desplegar
cd apps/web
npm run dev

# Hacer build local para probar
npm run build
npm run preview

# Actualizar cambios en Netlify
git add .
git commit -m "Descripción de tus cambios"
git push
```

---

## 📞 Soporte

Si tienes problemas durante el despliegue:
1. Revisa los logs de build en Netlify
2. Verifica que el archivo `netlify.toml` esté en `apps/web/`
3. Asegúrate de que `node_modules` esté en `.gitignore`

---

## 🎉 ¡Éxito!

Una vez desplegado, comparte tu URL:
`https://tu-sitio.netlify.app`

**Tu sistema Amaristo estará disponible 24/7 de forma gratuita** ✨
