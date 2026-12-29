import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { Garment } from "../Garment.ts"
import { Garments } from "../Garments.ts"

export const GarmentsPostgres = Layer.effect(
  Garments,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    const listAll = SqlSchema.findAll({
      Request: Schema.Void,
      Result: Garment,
      execute: () => sql`
        SELECT
          id,
          name,
          json_build_object('_tag', studio_status, 'id', studio_photo_id) AS "studioPhoto"
        FROM garments
        ORDER BY created_at DESC, id
      `,
    })

    return Garments.of({
      // Storage failures are defects, so SQL errors stay out of the service.
      list: listAll().pipe(Effect.orDie, Effect.withSpan("Garments.list")),
      add: Effect.fn("Garments.add")(({ id, name, studioPhoto }) =>
        sql`INSERT INTO garments ${sql.insert({
          id,
          name,
          studio_status: studioPhoto._tag,
          studio_photo_id: studioPhoto._tag === "Ready" ? studioPhoto.id : null,
        })}`.pipe(Effect.orDie, Effect.asVoid),
      ),
      studioPhotoReady: Effect.fn("Garments.studioPhotoReady")((id, photo) =>
        sql`
          UPDATE garments SET
            studio_status = 'Ready',
            studio_photo_id = ${photo.id},
            studio_model = ${photo.madeWith.model},
            studio_prompt_version = ${photo.madeWith.promptVersion}
          WHERE id = ${id}
        `.pipe(Effect.orDie, Effect.asVoid),
      ),
      studioPhotoFailed: Effect.fn("Garments.studioPhotoFailed")((id) =>
        sql`UPDATE garments SET studio_status = 'Failed' WHERE id = ${id}`.pipe(
          Effect.orDie,
          Effect.asVoid,
        ),
      ),
      failPendingStudioPhotos: sql`
        UPDATE garments SET studio_status = 'Failed' WHERE studio_status = 'Pending'
      `.pipe(Effect.orDie, Effect.asVoid, Effect.withSpan("Garments.failPendingStudioPhotos")),
    })
  }),
)
