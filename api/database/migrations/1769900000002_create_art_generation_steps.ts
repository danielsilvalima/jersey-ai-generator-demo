import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'art_generation_steps'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('generation_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('art_generations')
        .onDelete('CASCADE')
      table.string('step_key', 64).notNullable()
      table.string('status', 32).notNullable().defaultTo('pending')
      table.string('input_hash', 64).nullable()
      table.string('output_path', 1024).nullable()
      table.string('provider', 32).nullable()
      table.string('model', 128).nullable()
      table.integer('attempts').unsigned().notNullable().defaultTo(0)
      table.integer('duration_ms').unsigned().nullable()
      table.string('error_code', 64).nullable()
      table.json('metadata').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.unique(['generation_id', 'step_key'])
      table.index(['generation_id', 'status'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
