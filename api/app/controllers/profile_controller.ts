import type { HttpContext } from '@adonisjs/core/http'

export default class ProfileController {
  async show({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok({
      data: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role === 'administrador' ? 'administrador' : 'administrativo',
        createdAt: user.createdAt?.toISO?.() ?? user.createdAt,
        updatedAt: user.updatedAt?.toISO?.() ?? user.updatedAt,
        initials: user.initials,
      },
    })
  }
}
