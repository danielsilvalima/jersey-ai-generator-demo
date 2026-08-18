import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('output_mode', 64).nullable()
      table.json('mockup3d_reference_file').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('output_mode')
      table.dropColumn('mockup3d_reference_file')
    })
  }
}
