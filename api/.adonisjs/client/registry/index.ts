/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

const placeholder: any = {}

const routes = {
  'auth.new_account.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/signup',
    tokens: [{"old":"/api/v1/auth/signup","type":0,"val":"api","end":""},{"old":"/api/v1/auth/signup","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/signup","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/signup","type":0,"val":"signup","end":""}],
    types: placeholder as Registry['auth.new_account.store']['types'],
  },
  'auth.access_tokens.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/login',
    tokens: [{"old":"/api/v1/auth/login","type":0,"val":"api","end":""},{"old":"/api/v1/auth/login","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/login","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/login","type":0,"val":"login","end":""}],
    types: placeholder as Registry['auth.access_tokens.store']['types'],
  },
  'profile.profile.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/account/profile',
    tokens: [{"old":"/api/v1/account/profile","type":0,"val":"api","end":""},{"old":"/api/v1/account/profile","type":0,"val":"v1","end":""},{"old":"/api/v1/account/profile","type":0,"val":"account","end":""},{"old":"/api/v1/account/profile","type":0,"val":"profile","end":""}],
    types: placeholder as Registry['profile.profile.show']['types'],
  },
  'profile.access_tokens.destroy': {
    methods: ["POST"],
    pattern: '/api/v1/account/logout',
    tokens: [{"old":"/api/v1/account/logout","type":0,"val":"api","end":""},{"old":"/api/v1/account/logout","type":0,"val":"v1","end":""},{"old":"/api/v1/account/logout","type":0,"val":"account","end":""},{"old":"/api/v1/account/logout","type":0,"val":"logout","end":""}],
    types: placeholder as Registry['profile.access_tokens.destroy']['types'],
  },
  'users.users.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/users',
    tokens: [{"old":"/api/v1/users","type":0,"val":"api","end":""},{"old":"/api/v1/users","type":0,"val":"v1","end":""},{"old":"/api/v1/users","type":0,"val":"users","end":""}],
    types: placeholder as Registry['users.users.index']['types'],
  },
  'users.users.store': {
    methods: ["POST"],
    pattern: '/api/v1/users',
    tokens: [{"old":"/api/v1/users","type":0,"val":"api","end":""},{"old":"/api/v1/users","type":0,"val":"v1","end":""},{"old":"/api/v1/users","type":0,"val":"users","end":""}],
    types: placeholder as Registry['users.users.store']['types'],
  },
  'users.users.update': {
    methods: ["PUT"],
    pattern: '/api/v1/users/:id',
    tokens: [{"old":"/api/v1/users/:id","type":0,"val":"api","end":""},{"old":"/api/v1/users/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/users/:id","type":0,"val":"users","end":""},{"old":"/api/v1/users/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['users.users.update']['types'],
  },
  'users.users.update_password': {
    methods: ["PATCH"],
    pattern: '/api/v1/users/:id/password',
    tokens: [{"old":"/api/v1/users/:id/password","type":0,"val":"api","end":""},{"old":"/api/v1/users/:id/password","type":0,"val":"v1","end":""},{"old":"/api/v1/users/:id/password","type":0,"val":"users","end":""},{"old":"/api/v1/users/:id/password","type":1,"val":"id","end":""},{"old":"/api/v1/users/:id/password","type":0,"val":"password","end":""}],
    types: placeholder as Registry['users.users.update_password']['types'],
  },
  'studio.art_generations.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations',
    tokens: [{"old":"/api/v1/studio/generations","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"generations","end":""}],
    types: placeholder as Registry['studio.art_generations.index']['types'],
  },
  'studio.art_generations.store': {
    methods: ["POST"],
    pattern: '/api/v1/studio/generations',
    tokens: [{"old":"/api/v1/studio/generations","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations","type":0,"val":"generations","end":""}],
    types: placeholder as Registry['studio.art_generations.store']['types'],
  },
  'studio.art_generations.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id',
    tokens: [{"old":"/api/v1/studio/generations/:id","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['studio.art_generations.show']['types'],
  },
  'studio.art_generations.regenerate': {
    methods: ["POST"],
    pattern: '/api/v1/studio/generations/:id/regenerate',
    tokens: [{"old":"/api/v1/studio/generations/:id/regenerate","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/regenerate","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/regenerate","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/regenerate","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/regenerate","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/regenerate","type":0,"val":"regenerate","end":""}],
    types: placeholder as Registry['studio.art_generations.regenerate']['types'],
  },
  'studio.art_generations.approve': {
    methods: ["POST"],
    pattern: '/api/v1/studio/generations/:id/approve',
    tokens: [{"old":"/api/v1/studio/generations/:id/approve","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/approve","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/approve","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/approve","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/approve","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/approve","type":0,"val":"approve","end":""}],
    types: placeholder as Registry['studio.art_generations.approve']['types'],
  },
  'studio.art_generations.download': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/download',
    tokens: [{"old":"/api/v1/studio/generations/:id/download","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/download","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/download","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/download","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/download","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/download","type":0,"val":"download","end":""}],
    types: placeholder as Registry['studio.art_generations.download']['types'],
  },
  'studio.art_generations.preview_art': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/art',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/art","type":0,"val":"art","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_art']['types'],
  },
  'studio.art_generations.preview_extra_asset': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/assets/:assetId/preview',
    tokens: [{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"assets","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":1,"val":"assetId","end":""},{"old":"/api/v1/studio/generations/:id/assets/:assetId/preview","type":0,"val":"preview","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_extra_asset']['types'],
  },
  'studio.art_generations.preview_input_reference': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/input-reference/:index',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":0,"val":"input-reference","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-reference/:index","type":1,"val":"index","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_input_reference']['types'],
  },
  'studio.art_generations.preview_input_mockup_3_d': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/input-mockup3d',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/input-mockup3d","type":0,"val":"input-mockup3d","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_input_mockup_3_d']['types'],
  },
  'studio.art_generations.preview_mockup': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/mockup',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/mockup","type":0,"val":"mockup","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_mockup']['types'],
  },
  'studio.art_generations.preview_matriz': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/matriz',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/matriz","type":0,"val":"matriz","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_matriz']['types'],
  },
  'studio.art_generations.preview_thumb': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/thumb',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/thumb","type":0,"val":"thumb","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_thumb']['types'],
  },
  'studio.art_generations.preview_motor_raw': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/motor-raw',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/motor-raw","type":0,"val":"motor-raw","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_motor_raw']['types'],
  },
  'studio.art_generations.preview_panel': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/studio/generations/:id/preview/panel/:panelKey',
    tokens: [{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"api","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"v1","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"studio","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"generations","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":1,"val":"id","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"preview","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":0,"val":"panel","end":""},{"old":"/api/v1/studio/generations/:id/preview/panel/:panelKey","type":1,"val":"panelKey","end":""}],
    types: placeholder as Registry['studio.art_generations.preview_panel']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
