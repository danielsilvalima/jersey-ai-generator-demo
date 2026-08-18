import { BaseSeeder } from '@adonisjs/lucid/seeders'
import hash from '@adonisjs/core/services/hash'
import env from '#start/env'
import User from '#models/user'

/** E-mail legado usado em desenvolvimento local — migrado para o admin demo. */
const LEGACY_DEV_EMAIL = 'daniel.silvalima89@gmail.com'

const DEFAULT_ADMIN_EMAIL = 'demo@demo.local'
const DEFAULT_ADMIN_PASSWORD = 'Demo@123456'

export default class AdminUserSeeder extends BaseSeeder {
  async run() {
    const adminEmail = env.get('SEED_ADMIN_EMAIL') ?? DEFAULT_ADMIN_EMAIL
    const adminPassword = env.get('SEED_ADMIN_PASSWORD') ?? DEFAULT_ADMIN_PASSWORD

    const legacy = await User.findBy('email', LEGACY_DEV_EMAIL)
    if (legacy) {
      legacy.email = adminEmail
      legacy.fullName = legacy.fullName ?? 'Administrador'
      legacy.role = 'administrador'
      await legacy.save()
      console.log(`✅ Usuário legado migrado: ${LEGACY_DEV_EMAIL} → ${adminEmail} (senha mantida)`)
      return
    }

    await User.updateOrCreate(
      { email: adminEmail },
      {
        fullName: 'Administrador',
        email: adminEmail,
        password: await hash.make(adminPassword),
        role: 'administrador',
      }
    )

    console.log('✅ Admin seed concluído (Jersey AI Demo)')
    console.log(`📧 E-mail: ${adminEmail}`)
    console.log('🔑 Senha: SEED_ADMIN_PASSWORD ou Demo@123456')
  }
}
