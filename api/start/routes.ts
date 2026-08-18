/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/', () => {
  return { hello: 'Jersey AI Demo' }
})

router
  .group(() => {
    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store'])
        router.post('login', [controllers.AccessTokens, 'store'])
      })
      .prefix('auth')
      .as('auth')

    router
      .group(() => {
        router.get('profile', [controllers.Profile, 'show'])
        router.post('logout', [controllers.AccessTokens, 'destroy'])
      })
      .prefix('account')
      .as('profile')
      .use(middleware.auth())

    router
      .group(() => {
        router.get('/', [controllers.Users, 'index'])
        router.post('/', [controllers.Users, 'store'])
        router.put(':id', [controllers.Users, 'update'])
        router.patch(':id/password', [controllers.Users, 'updatePassword'])
      })
      .prefix('users')
      .as('users')
      .use(middleware.auth())

    router
      .group(() => {
        router.get('generations', [controllers.ArtGenerations, 'index'])
        router.post('generations', [controllers.ArtGenerations, 'store'])
        router.get('generations/:id', [controllers.ArtGenerations, 'show'])
        router.post('generations/:id/regenerate', [controllers.ArtGenerations, 'regenerate'])
        router.post('generations/:id/approve', [controllers.ArtGenerations, 'approve'])
        router.get('generations/:id/download', [controllers.ArtGenerations, 'download'])
        router.get('generations/:id/preview/art', [controllers.ArtGenerations, 'previewArt'])
        router.get('generations/:id/assets/:assetId/preview', [
          controllers.ArtGenerations,
          'previewExtraAsset',
        ])
        router.get('generations/:id/preview/input-reference/:index', [
          controllers.ArtGenerations,
          'previewInputReference',
        ])
        router.get('generations/:id/preview/input-mockup3d', [
          controllers.ArtGenerations,
          'previewInputMockup3d',
        ])
        router.get('generations/:id/preview/mockup', [controllers.ArtGenerations, 'previewMockup'])
        router.get('generations/:id/preview/matriz', [controllers.ArtGenerations, 'previewMatriz'])
        router.get('generations/:id/preview/thumb', [controllers.ArtGenerations, 'previewThumb'])
        router.get('generations/:id/preview/motor-raw', [
          controllers.ArtGenerations,
          'previewMotorRaw',
        ])
        router.get('generations/:id/preview/panel/:panelKey', [
          controllers.ArtGenerations,
          'previewPanel',
        ])
      })
      .prefix('studio')
      .as('studio')
      .use(middleware.auth())
  })
  .prefix('/api/v1')
