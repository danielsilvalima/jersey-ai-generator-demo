import type User from '#models/user'

export const USER_ROLES = ['administrador', 'administrativo'] as const
export type UserRole = (typeof USER_ROLES)[number]

export function isAdministrador(user: Pick<User, 'role'>): boolean {
  return user.role === 'administrador'
}

/** Admin manages everyone; any user manages only their own account. */
export function canManageUser(
  actor: Pick<User, 'id' | 'role'>,
  targetId: number
): boolean {
  return isAdministrador(actor) || actor.id === targetId
}

/** Admin can access any generation; others only their own. */
export function canAccessGeneration(
  actor: Pick<User, 'id' | 'role'>,
  generationUserId: number
): boolean {
  return isAdministrador(actor) || actor.id === generationUserId
}

export function roleLabel(role: UserRole): string {
  return role === 'administrador' ? 'Administrador' : 'Administrativo'
}

