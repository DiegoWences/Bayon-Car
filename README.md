# BayonCar

App privada (PWA) para compartir el Hyundai Bayon: reservas, averías y revisiones, papeles, fotos y kilómetros.

- `src/`: la app (React)
- `server/`: servidor con el login y los datos (Node + Hono)
- `db/migrations/`: esquema de PostgreSQL; se aplica solo al arrancar

## Arrancar

Con Docker abierto:

```
docker compose up -d --build
```

La app queda en http://localhost:8080 y vuelve a arrancar sola cada vez que se abre Docker. PostgreSQL queda en `127.0.0.1:5432` (usuario y base `bayoncar`, contraseña en `.env`). En un PC nuevo, antes hay que crear `.env` a partir de `.env.example`.

## Modo prueba

Con `MODO_PRUEBA=1` en `.env` se entra con un botón, como Diego o como su hermana, sobre una base aparte (`bayoncar_prueba`) con datos inventados. La base real, `bayoncar`, no se toca. **Nunca debe estar activo en internet.** Para desactivarlo, borra esa línea y ejecuta `docker compose up -d`.

Para empezar de cero las pruebas:

```
docker compose exec db dropdb -U bayoncar --force bayoncar_prueba
docker compose restart app
```

## Cuentas

Se crean desde la propia app. Sin modo prueba, la primera vez pide crear tu cuenta con el `CODIGO_INICIAL` del servidor; así nadie puede adelantarse. La segunda se crea desde **Coche > Cuentas**, donde también se cambia la contraseña. No caben más de dos.

Si alguien olvida su contraseña: `docker compose exec app node server/user.ts correo Nombre azul|naranja`.

## Copia de seguridad

Incluye todo, también fotos y documentos:

```
docker compose exec db pg_dump -U bayoncar -Fc -f /tmp/copia.dump bayoncar
docker compose cp db:/tmp/copia.dump ./bayoncar.dump
```

Guárdala fuera de este PC. **`docker compose down -v` borra todos los datos**; sin `-v`, no.

## Desarrollo

```
npm install
docker compose stop app
npm run dev:api     # servidor, en una terminal
npm run dev         # app con recarga automática, en otra
npm test            # usa su propia base de datos, bayoncar_test
```

## Pendiente

- **Publicar en AWS.** Candidato: plan gratis Amplify Basic. Por confirmar: que admita este servidor y la extensión `btree_gist`. Límites que obligan a adaptar cosas: 1 GB de base de datos, 6 MB por petición (hoy se admiten archivos de 20 MB) y pausa tras 7 días sin uso.
- **Conexión con el coche:** primero hay que confirmar que el Bayon tiene Bluelink activo.
- **Vista 360°:** 36 fotos alrededor del coche.
