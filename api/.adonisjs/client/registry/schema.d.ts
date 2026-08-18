/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractResponse } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'auth.new_account.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/signup'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').signupValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').signupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.access_tokens.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').loginValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').loginValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/access_tokens_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/access_tokens_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'profile.profile.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/account/profile'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['show']>>>
    }
  }
  'profile.access_tokens.destroy': {
    methods: ["POST"]
    pattern: '/api/v1/account/logout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/access_tokens_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/access_tokens_controller').default['destroy']>>>
    }
  }
  'users.users.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/users_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/users_controller').default['index']>>>
    }
  }
  'users.users.store': {
    methods: ["POST"]
    pattern: '/api/v1/users'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').adminCreateUserValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').adminCreateUserValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/users_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/users_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'users.users.update': {
    methods: ["PUT"]
    pattern: '/api/v1/users/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').adminUpdateUserValidator)>|InferInput<(typeof import('#validators/user').selfUpdateUserValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/user').adminUpdateUserValidator)>|InferInput<(typeof import('#validators/user').selfUpdateUserValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/users_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/users_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'users.users.update_password': {
    methods: ["PATCH"]
    pattern: '/api/v1/users/:id/password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').changePasswordValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/user').changePasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/users_controller').default['updatePassword']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/users_controller').default['updatePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'studio.art_generations.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['index']>>>
    }
  }
  'studio.art_generations.store': {
    methods: ["POST"]
    pattern: '/api/v1/studio/generations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['store']>>>
    }
  }
  'studio.art_generations.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['show']>>>
    }
  }
  'studio.art_generations.regenerate': {
    methods: ["POST"]
    pattern: '/api/v1/studio/generations/:id/regenerate'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['regenerate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['regenerate']>>>
    }
  }
  'studio.art_generations.approve': {
    methods: ["POST"]
    pattern: '/api/v1/studio/generations/:id/approve'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['approve']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['approve']>>>
    }
  }
  'studio.art_generations.download': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/download'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['download']>>>
    }
  }
  'studio.art_generations.preview_art': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/art'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewArt']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewArt']>>>
    }
  }
  'studio.art_generations.preview_extra_asset': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/assets/:assetId/preview'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; assetId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewExtraAsset']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewExtraAsset']>>>
    }
  }
  'studio.art_generations.preview_input_reference': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/input-reference/:index'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; index: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewInputReference']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewInputReference']>>>
    }
  }
  'studio.art_generations.preview_input_mockup_3_d': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/input-mockup3d'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewInputMockup3d']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewInputMockup3d']>>>
    }
  }
  'studio.art_generations.preview_mockup': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/mockup'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMockup']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMockup']>>>
    }
  }
  'studio.art_generations.preview_matriz': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/matriz'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMatriz']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMatriz']>>>
    }
  }
  'studio.art_generations.preview_thumb': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/thumb'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewThumb']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewThumb']>>>
    }
  }
  'studio.art_generations.preview_motor_raw': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/motor-raw'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMotorRaw']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewMotorRaw']>>>
    }
  }
  'studio.art_generations.preview_panel': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/studio/generations/:id/preview/panel/:panelKey'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; panelKey: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewPanel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/art_generations_controller').default['previewPanel']>>>
    }
  }
}
