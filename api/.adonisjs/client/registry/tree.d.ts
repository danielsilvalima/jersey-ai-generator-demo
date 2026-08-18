/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  auth: {
    newAccount: {
      store: typeof routes['auth.new_account.store']
    }
    accessTokens: {
      store: typeof routes['auth.access_tokens.store']
    }
  }
  profile: {
    profile: {
      show: typeof routes['profile.profile.show']
    }
    accessTokens: {
      destroy: typeof routes['profile.access_tokens.destroy']
    }
  }
  users: {
    users: {
      index: typeof routes['users.users.index']
      store: typeof routes['users.users.store']
      update: typeof routes['users.users.update']
      updatePassword: typeof routes['users.users.update_password']
    }
  }
  studio: {
    artGenerations: {
      index: typeof routes['studio.art_generations.index']
      store: typeof routes['studio.art_generations.store']
      show: typeof routes['studio.art_generations.show']
      regenerate: typeof routes['studio.art_generations.regenerate']
      approve: typeof routes['studio.art_generations.approve']
      download: typeof routes['studio.art_generations.download']
      previewArt: typeof routes['studio.art_generations.preview_art']
      previewExtraAsset: typeof routes['studio.art_generations.preview_extra_asset']
      previewInputReference: typeof routes['studio.art_generations.preview_input_reference']
      previewInputMockup3D: typeof routes['studio.art_generations.preview_input_mockup_3_d']
      previewMockup: typeof routes['studio.art_generations.preview_mockup']
      previewMatriz: typeof routes['studio.art_generations.preview_matriz']
      previewThumb: typeof routes['studio.art_generations.preview_thumb']
      previewMotorRaw: typeof routes['studio.art_generations.preview_motor_raw']
      previewPanel: typeof routes['studio.art_generations.preview_panel']
    }
  }
}
