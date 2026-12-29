import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { Garment, type GarmentId, type GarmentPhoto } from "../Garment.ts"
import { Garments } from "../Garments.ts"

export const GarmentsPostgres = Layer.effect(
  Garments,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    const photo = (side: "front" | "back") => sql`(
      SELECT json_build_object(
        'id', id,
        'studio', json_build_object(
          'status', studio_status, 'id', studio_photo_id, 'inUse', studio_in_use
        )
      )
      FROM garment_photos
      WHERE garment_id = garments.id AND side = ${side}
    )`

    const listAll = SqlSchema.findAll({
      Request: Schema.Void,
      Result: Garment,
      execute: () => sql`
        SELECT id, name, ${photo("front")} AS front, ${photo("back")} AS back
        FROM garments
        ORDER BY created_at DESC, id
      `,
    })

    /** No rows come back when the garment is missing or already has that side. */
    const addPhoto = (garmentId: GarmentId, side: "front" | "back", { id, studio }: GarmentPhoto) =>
      sql`
        INSERT INTO garment_photos
          (id, garment_id, side, studio_status, studio_photo_id, studio_in_use)
        SELECT
          ${id}::uuid, id, ${side}::text, ${studio.status}::text, ${studio.id}::uuid,
          ${studio.inUse}::boolean
        FROM garments
        WHERE id = ${garmentId}
        ON CONFLICT (garment_id, side) DO NOTHING
        RETURNING id
      `

    return Garments.of({
      // Storage failures are defects, so SQL errors stay out of the service.
      list: listAll().pipe(Effect.orDie, Effect.withSpan("Garments.list")),
      add: Effect.fn("Garments.add")(({ id, name, front, back }) =>
        sql`INSERT INTO garments ${sql.insert({ id, name })}`.pipe(
          Effect.andThen(addPhoto(id, "front", front)),
          Effect.andThen(back === null ? Effect.void : addPhoto(id, "back", back)),
          sql.withTransaction,
          Effect.orDie,
          Effect.asVoid,
        ),
      ),
      addBack: Effect.fn("Garments.addBack")((id, back) =>
        addPhoto(id, "back", back).pipe(
          Effect.orDie,
          Effect.map((rows) => rows.length > 0),
        ),
      ),
      studioPhotoReady: Effect.fn("Garments.studioPhotoReady")((id, photo) =>
        sql`
          UPDATE garment_photos SET
            studio_status = 'Ready',
            studio_photo_id = ${photo.id},
            studio_in_use = true,
            studio_model = ${photo.madeWith.model},
            studio_prompt_version = ${photo.madeWith.promptVersion}
          WHERE id = ${id}
        `.pipe(Effect.orDie, Effect.asVoid),
      ),
      studioPhotoFailed: Effect.fn("Garments.studioPhotoFailed")((id) =>
        sql`UPDATE garment_photos SET studio_status = 'Failed' WHERE id = ${id}`.pipe(
          Effect.orDie,
          Effect.asVoid,
        ),
      ),
      claimStudioPhoto: Effect.fn("Garments.claimStudioPhoto")((id) =>
        sql`
          UPDATE garment_photos SET studio_status = 'Pending'
          WHERE id = ${id} AND studio_status <> 'Pending'
          RETURNING id
        `.pipe(
          Effect.orDie,
          Effect.map((rows) => rows.length > 0),
        ),
      ),
      useStudioPhoto: Effect.fn("Garments.useStudioPhoto")((id, inUse) =>
        sql`UPDATE garment_photos SET studio_in_use = ${inUse} WHERE id = ${id}`.pipe(
          Effect.orDie,
          Effect.asVoid,
        ),
      ),
      failPendingStudioPhotos: sql`
        UPDATE garment_photos SET studio_status = 'Failed' WHERE studio_status = 'Pending'
      `.pipe(Effect.orDie, Effect.asVoid, Effect.withSpan("Garments.failPendingStudioPhotos")),
    })
  }),
)
