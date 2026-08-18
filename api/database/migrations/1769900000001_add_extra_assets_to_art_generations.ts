import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.json('extra_assets').nullable()
      table.string('product_type', 32).nullable()
      table.string('production_mode', 32).nullable()
      table.string('pipeline_version', 64).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('extra_assets')
      table.dropColumn('product_type')
      table.dropColumn('production_mode')
      table.dropColumn('pipeline_version')
    })
  }
}
