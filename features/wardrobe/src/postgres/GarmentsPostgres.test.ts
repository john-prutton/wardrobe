import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { PgliteClient, PgliteMigrator } from "@effect/sql-pglite"

import { GarmentId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { GarmentsPostgres, migrations } from "./index.ts"

const Database = PgliteMigrator.layer({ loader: PgliteMigrator.fromRecord(migrations) }).pipe(
  Layer.provideMerge(PgliteClient.layer({})),
  Layer.provide(NodeServices.layer),
)

it.effect("lists garments newest first", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const garments = yield* Garments
    assert.deepStrictEqual(yield* garments.list, [])

    yield* sql`
      INSERT INTO garments (id, name, created_at) VALUES
        ('00000000-0000-4000-8000-000000000001', 'Old coat', '2026-01-01'),
        ('00000000-0000-4000-8000-000000000002', 'New shirt', '2026-02-01')
    `
    const names = (yield* garments.list).map((garment) => garment.name)
    assert.deepStrictEqual(names, ["New shirt", "Old coat"])
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("adds a garment", () =>
  Effect.gen(function* () {
    const garments = yield* Garments
    const shirt = {
      id: GarmentId.make("00000000-0000-4000-8000-000000000001"),
      name: "White shirt",
    }
    yield* garments.add(shirt)
    assert.deepStrictEqual(yield* garments.list, [shirt])
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)
