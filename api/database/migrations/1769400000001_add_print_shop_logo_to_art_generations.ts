import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.json('print_shop_logo_file').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('print_shop_logo_file')
    })
  }
}
