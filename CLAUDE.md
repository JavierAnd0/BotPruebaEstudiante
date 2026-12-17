# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commits y pull requests

No dejar rastro de IA en commits ni PRs: sin `Co-Authored-By: Claude…`, sin "Generated with Claude Code", sin emojis 🤖 ni menciones a Claude/IA en mensajes, descripciones o nombres de rama. Mensajes en español, estilo `feat: …` / `fix: …`.

## Comandos

Monorepo con npm workspaces (`backend`, `frontend`). Desde la raíz:

```bash
npm install
docker compose up -d postgres      # también hay un servicio redis
cp backend/.env.example backend/.env && cp frontend/.env.example frontend/.env
npm run db:migrate                 # knex migrate:latest
npm run db:seed
npm run db:rollback
npm run dev                        # backend :3001 (nodemon) + frontend :5173 (Vite, proxy /api → :3001)
```

Tests (solo backend, Jest, sin base de datos):

```bash
npm test --workspace=backend                                   # jest --runInBand
cd backend && npx jest src/tests/unit/StudentLoginUseCase.test.js   # un archivo
cd backend && npx jest -t "nombre del test"                    # por nombre
```

`src/tests/setup.js` silencia `console.error`/`console.warn`. Frontend: `npm run build --workspace=frontend` (no hay config de ESLint en el repo, `npm run lint` falla).

Primer usuario (no hay contraseñas para staff):

```bash
cd backend && node scripts/bootstrap-admin.js admin@plataforma.co superadmin
node scripts/bootstrap-admin.js coord@x.co coordinator --school=san-jose-demo   # imprime una URL /auth/verify?token=…
```

## Arquitectura

### Backend (`backend/src`, Express + Knex/PostgreSQL, CommonJS)

Capas tipo clean architecture: `domain/` (reglas puras: escala colombiana, promedios, tokens, contraseñas, módulos), `application/` (casos de uso como clases con dependencias inyectadas por constructor), `infrastructure/` (Knex, email, PDF con Puppeteer, IA con `@anthropic-ai/sdk`, Excel con ExcelJS), `presentation/` (routers Express por recurso, montados en `app.js` bajo `/api/v1`). Muchas rutas consultan `db` directamente en lugar de pasar por un caso de uso; ambas formas conviven.

- **Multi-tenant por colegio.** Toda consulta de datos de colegio filtra por `req.schoolId`. Las rutas protegidas usan las cadenas de `presentation/middlewares/authMiddlewares.js`: `auth` = authenticate → tenant → loadSchoolContext → subscriptionGuard; `authFor('<módulo>')` añade `moduleGuard`. Luego `roles(...)` (roles válidos en `roles.middleware.js`: superadmin, school_admin, coordinator, teacher, parent, student).
- **Módulos por colegio** (`schools.enabled_modules`): attendance, grades, consolidation, comments, report_cards, delivery, portal. Fuente de verdad en `domain/schools/modules.js`; está duplicada en `frontend/src/shared/constants/modules.js` y deben mantenerse sincronizadas.
- **Autenticación.** Staff entra por magic link (`RequestMagicLinkUseCase`/`VerifyMagicLinkUseCase`); con `AUTH_DEV_ECHO_LINK=true` el enlace vuelve en la respuesta y la consola. Estudiantes entran con usuario + contraseña en `/c/:slug` (`StudentLoginUseCase`); sus cuentas son filas de `users` con `role='student'` y `student_id`, generadas por el superadmin (`application/auth/studentAccounts.js`). La contraseña se guarda en bcrypt y además cifrada (AES-GCM, `credential_secret`, llave `AUTH_CREDENTIAL_KEY`) para que el superadmin pueda volver a verla: nunca devolver `password_hash` ni `credential_secret` al cliente. Ambos flujos crean una sesión con token Bearer (`config/auth.js`).
- **Errores.** Lanzar `ValidationError` (422), `NotFoundError` (404), `ForbiddenError` (403) de `errorHandler.middleware.js`; el handler global los traduce. Validación de entrada con Zod vía `validate(schema, 'body'|'query'|'params')`, que reemplaza `req[source]` por el resultado parseado.
- **Correo.** `infrastructure/email/emailAdapter.js#createEmailAdapter()` elige Resend (`RESEND_API_KEY`), SMTP (`SMTP_*`) o un adaptador de consola que no envía.
- **Migraciones** en `infrastructure/database/migrations/NNN_nombre.js`, numeradas en secuencia; nunca editar una ya aplicada, crear la siguiente.
- **Orden de routers.** Routers con prefijos más específicos se montan antes (p. ej. `/students/import` antes de `/students`) y dentro de un router las rutas literales (`/me`, `/public/:slug`) van antes de `/:id`.

### Frontend (`frontend/src`, React 18 + Vite + Tailwind, zustand, react-router 6)

- `modules/<dominio>/` con `api/`, `pages/`, `components/`; `shared/` para cliente HTTP, layout y utilidades.
- `shared/api/client.js`: axios con `baseURL /api/v1`, adjunta el token del store `modules/auth/store/auth.store`, y ante un 401 limpia la sesión y redirige (`/login` para staff, `/c/<último slug>` o `/portal/login` para estudiantes).
- Rutas en `App.jsx`: `/app/*` staff (con `ProtectedRoute module=… allowedRoles=…`), `/superadmin/*`, `/portal/*` estudiante, `/c/:slug` login de estudiante. El destino por rol está en `landingPathForRole` (`modules/auth/hooks/useAuth.js`).
- Todo el texto de la UI está en español (Colombia).
