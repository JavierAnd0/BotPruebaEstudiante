# SaasColegio

Monorepo (npm workspaces): `backend` (Express + PostgreSQL/Knex) y `frontend` (React + Vite).

## Puesta en marcha (desarrollo)

```bash
npm install
docker compose up -d postgres          # base de datos

cp backend/.env.example backend/.env    # ajusta credenciales si hace falta
cp frontend/.env.example frontend/.env

npm run db:migrate
npm run db:seed
npm run dev                             # backend :3001 + frontend :5173
```

## Autenticación

Acceso **passwordless (magic link)**: no hay contraseñas. El usuario pide un
enlace en `/login` (o `/portal/login`) y recibe por correo un enlace de un solo
uso que crea la sesión.

En desarrollo, con `AUTH_DEV_ECHO_LINK=true`, el enlace se devuelve en la
respuesta de la API y se imprime en consola, así que no necesitas SMTP.

Para crear/entrar como el primer usuario:

```bash
cd backend
node scripts/bootstrap-admin.js admin@plataforma.co superadmin
node scripts/bootstrap-admin.js coordinador@sanjose.edu.co coordinator --school=san-jose-demo
# imprime una URL /auth/verify?token=... — ábrela en el navegador
```
