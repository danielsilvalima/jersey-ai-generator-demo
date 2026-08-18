import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.json('client_brief').nullable()
      table.json('element_positions').nullable()
      table.json('mold_panels').nullable()
      table.boolean('mold_only').nullable()
      table.json('reference_files').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('client_brief')
      table.dropColumn('element_positions')
      table.dropColumn('mold_panels')
      table.dropColumn('mold_only')
      table.dropColumn('reference_files')
    })
  }
}
