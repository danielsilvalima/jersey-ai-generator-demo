import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('matriz_pdf_path', 512).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('matriz_pdf_path')
    })
  }
}
