import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('art_layout', 40).nullable().defaultTo('crest_centered')
      table.text('pattern_brief').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('art_layout')
      table.dropColumn('pattern_brief')
    })
  }
}
