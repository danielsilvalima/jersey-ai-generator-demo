import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'auth.new_account.store': { paramsTuple?: []; params?: {} }
    'auth.access_tokens.store': { paramsTuple?: []; params?: {} }
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'profile.access_tokens.destroy': { paramsTuple?: []; params?: {} }
    'users.users.index': { paramsTuple?: []; params?: {} }
    'users.users.store': { paramsTuple?: []; params?: {} }
    'users.users.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.users.update_password': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.index': { paramsTuple?: []; params?: {} }
    'studio.art_generations.store': { paramsTuple?: []; params?: {} }
    'studio.art_generations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.regenerate': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.approve': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_art': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_extra_asset': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'assetId': ParamValue} }
    'studio.art_generations.preview_input_reference': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'index': ParamValue} }
    'studio.art_generations.preview_input_mockup_3_d': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_mockup': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_matriz': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_thumb': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_motor_raw': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_panel': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'panelKey': ParamValue} }
  }
  GET: {
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'users.users.index': { paramsTuple?: []; params?: {} }
    'studio.art_generations.index': { paramsTuple?: []; params?: {} }
    'studio.art_generations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_art': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_extra_asset': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'assetId': ParamValue} }
    'studio.art_generations.preview_input_reference': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'index': ParamValue} }
    'studio.art_generations.preview_input_mockup_3_d': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_mockup': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_matriz': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_thumb': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_motor_raw': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_panel': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'panelKey': ParamValue} }
  }
  HEAD: {
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'users.users.index': { paramsTuple?: []; params?: {} }
    'studio.art_generations.index': { paramsTuple?: []; params?: {} }
    'studio.art_generations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_art': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_extra_asset': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'assetId': ParamValue} }
    'studio.art_generations.preview_input_reference': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'index': ParamValue} }
    'studio.art_generations.preview_input_mockup_3_d': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_mockup': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_matriz': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_thumb': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_motor_raw': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.preview_panel': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'panelKey': ParamValue} }
  }
  POST: {
    'auth.new_account.store': { paramsTuple?: []; params?: {} }
    'auth.access_tokens.store': { paramsTuple?: []; params?: {} }
    'profile.access_tokens.destroy': { paramsTuple?: []; params?: {} }
    'users.users.store': { paramsTuple?: []; params?: {} }
    'studio.art_generations.store': { paramsTuple?: []; params?: {} }
    'studio.art_generations.regenerate': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'studio.art_generations.approve': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'users.users.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'users.users.update_password': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}