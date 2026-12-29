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
  "0004_add_garment_photos": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      CREATE TABLE garment_photos (
        id UUID PRIMARY KEY,
        garment_id UUID NOT NULL REFERENCES garments (id),
        side TEXT NOT NULL CHECK (side IN ('front', 'back')),
        studio_status TEXT NOT NULL DEFAULT 'None'
          CHECK (studio_status IN ('None', 'Pending', 'Ready', 'Failed')),
        studio_photo_id UUID,
        studio_model TEXT,
        studio_prompt_version TEXT,
        studio_in_use BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (garment_id, side),
        CHECK (studio_status <> 'Ready' OR studio_photo_id IS NOT NULL)
      )
    `
    // A garment's one photo becomes its front. It takes the garment's id, which
    // its stored images are already filed under.
    yield* sql`
      INSERT INTO garment_photos (
        id, garment_id, side, studio_status, studio_photo_id, studio_model,
        studio_prompt_version, studio_in_use, created_at
      )
      SELECT
        id, id, 'front', studio_status, studio_photo_id, studio_model,
        studio_prompt_version, studio_in_use, created_at
      FROM garments
    `
    yield* sql`
      ALTER TABLE garments
        DROP COLUMN studio_status,
        DROP COLUMN studio_photo_id,
        DROP COLUMN studio_model,
        DROP COLUMN studio_prompt_version,
        DROP COLUMN studio_in_use
    `
  }),
}
