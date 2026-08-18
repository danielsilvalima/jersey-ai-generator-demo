declare module 'pngjs' {
  import type { Buffer } from 'node:buffer'

  export class PNG {
    static sync: {
      read(buffer: Buffer): { width: number; height: number; data: Buffer }
      write(png: PNG): Buffer
    }

    data: Buffer

    constructor(options: {
      width: number
      height: number
      colorType?: number
      inputColorType?: number
      inputHasAlpha?: boolean
    })
  }
}
