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
          json_build_object(
            'status', studio_status, 'id', studio_photo_id, 'inUse', studio_in_use
          ) AS "studioPhoto"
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
          studio_status: studioPhoto.status,
          studio_photo_id: studioPhoto.id,
          studio_in_use: studioPhoto.inUse,
        })}`.pipe(Effect.orDie, Effect.asVoid),
      ),
      studioPhotoReady: Effect.fn("Garments.studioPhotoReady")((id, photo) =>
        sql`
          UPDATE garments SET
            studio_status = 'Ready',
            studio_photo_id = ${photo.id},
            studio_in_use = true,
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
      claimStudioPhoto: Effect.fn("Garments.claimStudioPhoto")((id) =>
        sql`
          UPDATE garments SET studio_status = 'Pending'
          WHERE id = ${id} AND studio_status <> 'Pending'
          RETURNING id
        `.pipe(
          Effect.orDie,
          Effect.map((rows) => rows.length > 0),
        ),
      ),
      useStudioPhoto: Effect.fn("Garments.useStudioPhoto")((id, inUse) =>
        sql`UPDATE garments SET studio_in_use = ${inUse} WHERE id = ${id}`.pipe(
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
