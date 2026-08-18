import vine from '@vinejs/vine'
import { USER_ROLES } from '#lib/user_roles'

/**
 * Shared rules for email and password.
 */
const email = () => vine.string().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(32)
const role = () => vine.enum(USER_ROLES)

/**
 * Validator to use when performing self-signup
 */
export const signupValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
})

/**
 * Validator to use before validating user credentials
 * during login
 */
export const loginValidator = vine.create({
  email: email(),
  password: vine.string(),
})

export const adminCreateUserValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
  role: role(),
})

export const changePasswordValidator = vine.create({
  password: password(),
  passwordConfirmation: password().sameAs('password'),
})

export const adminUpdateUserValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120),
  email: email(),
  role: role(),
})

export const selfUpdateUserValidator = vine.create({
  fullName: vine.string().trim().minLength(2).maxLength(120),
  email: email(),
})
