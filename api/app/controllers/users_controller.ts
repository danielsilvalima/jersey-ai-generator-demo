import User from '#models/user'
import { canManageUser, isAdministrador } from '#lib/user_roles'
import {
  adminCreateUserValidator,
  adminUpdateUserValidator,
  changePasswordValidator,
  selfUpdateUserValidator,
} from '#validators/user'
import type { HttpContext } from '@adonisjs/core/http'

function userPayload(user: User) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role === 'administrador' ? 'administrador' : 'administrativo',
    createdAt: user.createdAt?.toISO?.() ?? user.createdAt,
    updatedAt: user.updatedAt?.toISO?.() ?? user.updatedAt,
    initials: user.initials,
  }
}

async function ensureEmailAvailable(email: string, userId: number, response: HttpContext['response']) {
  const emailTaken = await User.query().where('email', email).whereNot('id', userId).first()
  if (emailTaken) {
    return response.conflict({ message: 'Este e-mail já está em uso.' })
  }
  return null
}

export default class UsersController {
  async index({ auth, response }: HttpContext) {
    const current = auth.getUserOrFail()

    const query = User.query().orderBy('full_name', 'asc').orderBy('email', 'asc')
    if (!isAdministrador(current)) {
      query.where('id', current.id)
    }

    const users = await query
    return response.ok({ data: users.map(userPayload) })
  }

  async store({ auth, request, response }: HttpContext) {
    const current = auth.getUserOrFail()
    if (!isAdministrador(current)) {
      return response.forbidden({ message: 'Apenas administradores podem cadastrar usuários.' })
    }

    const { fullName, email, password, role } = await request.validateUsing(adminCreateUserValidator)
    const user = await User.create({ fullName, email, password, role })

    return response.created({ data: userPayload(user) })
  }

  /**
   * Same rule as password change:
   * - administrador: edit any user (name, email, role)
   * - any user: edit only own registration (name, email; role unchanged)
   */
  async update({ auth, params, request, response }: HttpContext) {
    const current = auth.getUserOrFail()
    const targetId = Number(params.id)

    if (!Number.isFinite(targetId)) {
      return response.badRequest({ message: 'ID de usuário inválido.' })
    }

    if (!canManageUser(current, targetId)) {
      return response.forbidden({ message: 'Você não pode editar este usuário.' })
    }

    const target = await User.find(targetId)
    if (!target) {
      return response.notFound({ message: 'Usuário não encontrado.' })
    }

    if (isAdministrador(current)) {
      const { fullName, email, role } = await request.validateUsing(adminUpdateUserValidator)
      const conflict = await ensureEmailAvailable(email, target.id, response)
      if (conflict) return conflict
      target.fullName = fullName
      target.email = email
      target.role = role
    } else {
      const { fullName, email } = await request.validateUsing(selfUpdateUserValidator)
      const conflict = await ensureEmailAvailable(email, target.id, response)
      if (conflict) return conflict
      target.fullName = fullName
      target.email = email
    }

    await target.save()
    return response.ok({ data: userPayload(target) })
  }

  /**
   * - administrador: change any password
   * - any user: change only own password
   */
  async updatePassword({ auth, params, request, response }: HttpContext) {
    const current = auth.getUserOrFail()
    const targetId = Number(params.id)

    if (!Number.isFinite(targetId)) {
      return response.badRequest({ message: 'ID de usuário inválido.' })
    }

    if (!canManageUser(current, targetId)) {
      return response.forbidden({ message: 'Você não pode alterar a senha deste usuário.' })
    }

    const target = await User.find(targetId)
    if (!target) {
      return response.notFound({ message: 'Usuário não encontrado.' })
    }

    const { password } = await request.validateUsing(changePasswordValidator)
    target.password = password
    await target.save()

    return response.ok({ data: { message: 'Senha atualizada com sucesso.' } })
  }
}
