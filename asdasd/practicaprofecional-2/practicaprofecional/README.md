# Sistema de Control de Stock — Drugstore (LAN)

Sistema web para gestión de inventario de un drugstore, accesible desde cualquier dispositivo conectado a la misma red local (LAN). No requiere conexión a Internet.

---

## Requisitos

- [Node.js](https://nodejs.org/) v18 o superior
- npm (viene incluido con Node.js)
- Windows / Linux / macOS

---

## Instalación

1. Cloná o descargá el proyecto en tu máquina.

2. Abrí una terminal dentro de la carpeta `sistema-stock-lan` y ejecutá:

```bash
npm install
```

> En Node.js v20+ es posible que `better-sqlite3` necesite compilarse. Si al instalar aparece un aviso de scripts bloqueados, ejecutá:
>
> ```bash
> npm install-scripts approve better-sqlite3
> npm install
> ```
>
> Si el error persiste al iniciar, compilá el binario manualmente:
>
> ```bash
> npx node-gyp rebuild --directory node_modules/better-sqlite3
> ```

---

## Cómo ejecutar el servidor

```bash
npm start
```

La consola mostrará algo como:

```
==================================================
 Sistema de Control de Stock (Modo Red Local LAN)
 Acceso local:   http://localhost:3000
 Acceso en LAN:  http://192.168.1.50:3000
 Usuario inicial: admin | Contraseña: admin123
==================================================
```

- **Acceso local** — desde la misma máquina donde corre el servidor.
- **Acceso en LAN** — desde cualquier otra PC, notebook o celular conectado al mismo router. Abrí el navegador e ingresá la URL que aparece en consola.

> La base de datos `stock_drugstore.db` se crea automáticamente en la primera ejecución.

---

## Cómo iniciar sesión

Al abrir la URL en el navegador se muestra la pantalla de login.

### Credenciales iniciales

| Campo      | Valor      |
|------------|------------|
| Usuario    | `admin`    |
| Contraseña | `admin123` |

> **Importante:** cambiá la contraseña del administrador después del primer acceso desde la sección **Usuarios**.

---

## Funcionalidades

| Pestaña               | Descripción                                                                 |
|-----------------------|-----------------------------------------------------------------------------|
| **1. Productos y Stock** | Alta de productos, registro de movimientos (ingreso, salida, ajuste) e inventario actual con alertas de stock bajo. |
| **2. Categorías**     | Creación y baja de categorías para organizar los productos.                 |
| **3. Reportes Filtrados** | Historial de movimientos filtrable por fecha, categoría, producto y tipo. |
| **4. Usuarios**       | Alta de operadores y administradores del sistema (solo ADMIN).              |
| **5. Logs**           | Registro de cada inicio y cierre de sesión con IP y fecha/hora.             |

---

## Roles de usuario

| Rol        | Permisos                                                      |
|------------|---------------------------------------------------------------|
| `ADMIN`    | Acceso total, incluida la gestión de usuarios.                |
| `OPERADOR` | Gestión de productos, categorías, movimientos y reportes.     |

---

## Estructura del proyecto

```
sistema-stock-lan/
├── server.js          # Backend: API REST + base de datos SQLite
├── package.json
├── .gitignore
├── README.md
└── public/
    └── index.html     # Interfaz web completa (sin dependencias externas)
```

---

## Detener el servidor

Presioná `Ctrl + C` en la terminal donde está corriendo.
# practicaprofecional-2
