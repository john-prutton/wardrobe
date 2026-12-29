import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { PgliteClient, PgliteMigrator } from "@effect/sql-pglite"

import { type Garment, GarmentId, pendingStudioPhoto, StudioPhotoId } from "../Garment.ts"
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
    const shirt: Garment = {
      id: GarmentId.make("00000000-0000-4000-8000-000000000001"),
      name: "White shirt",
      studioPhoto: pendingStudioPhoto,
    }
    yield* garments.add(shirt)
    assert.deepStrictEqual(yield* garments.list, [shirt])
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("keeps track of studio photos", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const garments = yield* Garments
    const shirt = GarmentId.make("00000000-0000-4000-8000-000000000001")
    const coat = GarmentId.make("00000000-0000-4000-8000-000000000002")
    const photoId = StudioPhotoId.make("00000000-0000-4000-8000-000000000003")
    const states = Effect.map(garments.list, (all) =>
      Object.fromEntries(all.map((garment) => [garment.name, garment.studioPhoto])),
    )

    // A garment from before studio photos existed.
    yield* sql`INSERT INTO garments (id, name) VALUES ('00000000-0000-4000-8000-000000000004', 'Hat')`
    yield* garments.add({ id: shirt, name: "Shirt", studioPhoto: pendingStudioPhoto })
    yield* garments.add({ id: coat, name: "Coat", studioPhoto: pendingStudioPhoto })
    yield* garments.studioPhotoReady(shirt, {
      id: photoId,
      madeWith: { model: "some-model", promptVersion: "abc" },
    })
    yield* garments.failPendingStudioPhotos

    assert.deepStrictEqual(yield* states, {
      Hat: { status: "None", id: null, inUse: true },
      Shirt: { status: "Ready", id: photoId, inUse: true },
      Coat: { status: "Failed", id: null, inUse: true },
    })
    const [made] = yield* sql`
      SELECT studio_model, studio_prompt_version FROM garments WHERE id = ${shirt}
    `
    assert.deepStrictEqual(
      { ...made },
      { studio_model: "some-model", studio_prompt_version: "abc" },
    )
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("keeps the last studio photo through a new attempt, and lets only one start", () =>
  Effect.gen(function* () {
    const garments = yield* Garments
    const id = GarmentId.make("00000000-0000-4000-8000-000000000001")
    const photoId = StudioPhotoId.make("00000000-0000-4000-8000-000000000003")
    const studioPhoto = Effect.map(garments.list, ([garment]) => garment?.studioPhoto)
    const madeWith = { model: "some-model", promptVersion: "abc" }

    yield* garments.add({ id, name: "Shirt", studioPhoto: pendingStudioPhoto })
    assert.isFalse(yield* garments.claimStudioPhoto(id))
    yield* garments.studioPhotoReady(id, { id: photoId, madeWith })
    yield* garments.useStudioPhoto(id, false)
    assert.deepStrictEqual(yield* studioPhoto, { status: "Ready", id: photoId, inUse: false })

    assert.isTrue(yield* garments.claimStudioPhoto(id))
    assert.isFalse(yield* garments.claimStudioPhoto(id))
    yield* garments.studioPhotoFailed(id)
    assert.deepStrictEqual(yield* studioPhoto, { status: "Failed", id: photoId, inUse: false })

    // A new studio photo was asked for, so it's shown.
    yield* garments.studioPhotoReady(id, { id: photoId, madeWith })
    assert.deepStrictEqual(yield* studioPhoto, { status: "Ready", id: photoId, inUse: true })
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)
