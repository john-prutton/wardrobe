import * as Effect from "effect/Effect"
import * as SqlClient from "effect/sql/SqlClient"

export const migrations = {
  "0001_create_garments": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      CREATE TABLE garments (
        id UUID PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `
  }),
  "0002_add_studio_photos": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // The model and prompt version say which photos to redo after a change.
    yield* sql`
      ALTER TABLE garments
        ADD COLUMN studio_status TEXT NOT NULL DEFAULT 'None'
          CHECK (studio_status IN ('None', 'Pending', 'Ready', 'Failed')),
        ADD COLUMN studio_photo_id UUID,
        ADD COLUMN studio_model TEXT,
        ADD COLUMN studio_prompt_version TEXT,
        ADD CHECK (studio_status <> 'Ready' OR studio_photo_id IS NOT NULL)
    `
  }),
  "0003_choose_photo": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`ALTER TABLE garments ADD COLUMN studio_in_use BOOLEAN NOT NULL DEFAULT true`
  }),
}
