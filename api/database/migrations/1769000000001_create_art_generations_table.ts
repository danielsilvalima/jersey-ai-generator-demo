import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')

      table.text('prompt').notNullable()
      table.text('enriched_prompt').nullable()
      table.string('style', 64).notNullable()
      table.string('shirt_model', 128).notNullable()
      table.json('brand_palette').notNullable()

      table.string('status', 32).notNullable().defaultTo('processing')
      table.string('art_png_path', 1024).nullable()
      table.string('mockup_jpg_path', 1024).nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
