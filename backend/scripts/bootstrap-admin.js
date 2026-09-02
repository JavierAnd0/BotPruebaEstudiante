'use strict';

/**
 * Bootstrap de acceso para desarrollo / primer arranque.
 *
 * Uso:
 *   node scripts/bootstrap-admin.js <EMAIL> [rol] [--school=<slug|uuid>]
 *
 * Ejemplos:
 *   node scripts/bootstrap-admin.js admin@plataforma.co superadmin
 *   node scripts/bootstrap-admin.js coordinador@sanjose.edu.co coordinator --school=san-jose-demo
 *
 * Qué hace:
 *   1. Crea (o reutiliza) el usuario con ese email y rol.
 *   2. Para roles de colegio, lo asocia al colegio indicado (o al colegio demo).
 *   3. Genera un magic link válido e imprime la URL para iniciar sesión
 *      sin necesidad de un servidor SMTP.
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const knex = require('../src/infrastructure/database/knex/config');
const { generateRawToken, expiryFromMinutes, hashToken } = require('../src/domain/auth/tokens');
const config = require('../src/config/auth');

const VALID_ROLES = ['superadmin', 'school_admin', 'coordinator', 'teacher'];

const args = process.argv.slice(2);
const email = (args.find(a => !a.startsWith('--')) || '').trim().toLowerCase();
const role  = args.filter(a => !a.startsWith('--'))[1] || 'superadmin';
const schoolArg = (args.find(a => a.startsWith('--school=')) || '').split('=')[1];

if (!email || !VALID_ROLES.includes(role)) {
  console.error('\n❌  Uso: node scripts/bootstrap-admin.js <EMAIL> [%s] [--school=<slug|uuid>]\n', VALID_ROLES.join('|'));
  process.exit(1);
}

async function resolveSchoolId() {
  if (role === 'superadmin') return null;

  if (schoolArg) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolArg);
    const school = await knex('schools')
      .where(isUuid ? { id: schoolArg } : { slug: schoolArg })
      .first();
    if (!school) throw new Error(`No existe un colegio con slug/id "${schoolArg}".`);
    return school.id;
  }

  // Colegio demo por defecto
  let school = await knex('schools').where({ slug: 'san-jose-demo' }).first();
  if (!school) {
    const [row] = await knex('schools').insert({
      name:                'Colegio San José Demo',
      slug:                'san-jose-demo',
      nit:                 '900123456-1',
      dane_code:           '11001012345',
      city:                'Bogotá',
      department:          'Cundinamarca',
      primary_color:       '#1E3A8A',
      subscription_plan:   'trial',
      subscription_status: 'trial',
      trial_ends_at:       new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    }).returning('*');
    school = row;
    await knex('school_siee_config').insert({ school_id: school.id }).catch(() => {});
    console.log(`   ✅  Colegio demo creado: ${school.name} (${school.id})`);
  }
  return school.id;
}

async function bootstrap() {
  console.log('\n🚀  Bootstrap de acceso\n');

  const schoolId = await resolveSchoolId();

  let user = await knex('users').whereRaw('lower(email) = ?', [email]).first();

  if (user) {
    await knex('users').where({ id: user.id }).update({
      role,
      school_id: schoolId,
      is_active: true,
      updated_at: knex.fn.now(),
    });
    console.log(`   ♻️   Usuario actualizado: ${email} → ${role}`);
  } else {
    const [row] = await knex('users').insert({
      email,
      school_id:  schoolId,
      first_name: 'Admin',
      last_name:  'Bootstrap',
      role,
      is_active:  true,
    }).returning('*');
    user = row;
    console.log(`   ✅  Usuario creado: ${email} → ${role}`);
  }

  // ─── Magic link ───────────────────────────────────────────────────────────
  const rawToken = generateRawToken();
  await knex('login_tokens').insert({
    user_id:    user.id,
    token_hash: hashToken(rawToken),
    expires_at: expiryFromMinutes(Math.max(config.linkTtlMinutes, 60)),
  });

  console.log('\n✅  Enlace de acceso (válido por al menos 60 min, un solo uso):\n');
  console.log(`   ${config.buildVerifyUrl(rawToken)}\n`);
}

bootstrap()
  .catch((err) => { console.error('\n❌  Error:', err.message, '\n'); process.exitCode = 1; })
  .finally(() => knex.destroy());
