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
      execute: () => sql`SELECT id, name FROM garments ORDER BY created_at DESC, id`,
    })

    return Garments.of({
      // Storage failures are defects, so SQL errors stay out of the service.
      list: listAll().pipe(Effect.orDie, Effect.withSpan("Garments.list")),
      add: Effect.fn("Garments.add")((garment) =>
        sql`INSERT INTO garments ${sql.insert(garment)}`.pipe(Effect.orDie, Effect.asVoid),
      ),
    })
  }),
)
