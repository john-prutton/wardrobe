import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { PgliteClient, PgliteMigrator } from "@effect/sql-pglite"

import { type Garment, GarmentId, pendingStudioPhoto, PhotoId, StudioPhotoId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { GarmentsPostgres, migrations } from "./index.ts"

const Database = PgliteMigrator.layer({ loader: PgliteMigrator.fromRecord(migrations) }).pipe(
  Layer.provideMerge(PgliteClient.layer({})),
  Layer.provide(NodeServices.layer),
)

const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const pendingPhoto = (n: number) => ({ id: PhotoId.make(uuid(n)), studio: pendingStudioPhoto })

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
    yield* sql`INSERT INTO garment_photos (id, garment_id, side) SELECT id, id, 'front' FROM garments`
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
      front: pendingPhoto(2),
      back: null,
    }
    yield* garments.add(shirt)
    assert.deepStrictEqual(yield* garments.list, [shirt])

    const coat = {
      ...shirt,
      id: GarmentId.make(uuid(3)),
      front: pendingPhoto(4),
      back: pendingPhoto(5),
    }
    yield* garments.add(coat)
    assert.deepStrictEqual((yield* garments.list)[0], coat)
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("adds one back to a garment", () =>
  Effect.gen(function* () {
    const garments = yield* Garments
    const id = GarmentId.make(uuid(1))
    yield* garments.add({ id, name: "Shirt", front: pendingPhoto(2), back: null })
    assert.isTrue(yield* garments.addBack(id, pendingPhoto(3)))
    assert.isFalse(yield* garments.addBack(id, pendingPhoto(4)))
    assert.isFalse(yield* garments.addBack(GarmentId.make(uuid(9)), pendingPhoto(5)))
    assert.deepStrictEqual(yield* garments.list, [
      { id, name: "Shirt", front: pendingPhoto(2), back: pendingPhoto(3) },
    ])
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("keeps track of each side's studio photo", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const garments = yield* Garments
    const [front, back] = [pendingPhoto(2), pendingPhoto(3)]
    const studioId = StudioPhotoId.make(uuid(4))
    yield* garments.add({ id: GarmentId.make(uuid(1)), name: "Shirt", front, back })
    yield* garments.studioPhotoReady(front.id, {
      id: studioId,
      madeWith: { model: "some-model", promptVersion: "abc" },
    })
    yield* garments.failPendingStudioPhotos

    const [shirt] = yield* garments.list
    assert.deepStrictEqual(shirt?.front.studio, { status: "Ready", id: studioId, inUse: true })
    assert.deepStrictEqual(shirt?.back?.studio, { status: "Failed", id: null, inUse: true })
    const [made] = yield* sql`
      SELECT studio_model, studio_prompt_version FROM garment_photos WHERE id = ${front.id}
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
    const front = pendingPhoto(2)
    const { id } = front
    const studioId = StudioPhotoId.make(uuid(3))
    const studio = Effect.map(garments.list, ([garment]) => garment?.front.studio)
    const madeWith = { model: "some-model", promptVersion: "abc" }

    yield* garments.add({ id: GarmentId.make(uuid(1)), name: "Shirt", front, back: null })
    assert.isFalse(yield* garments.claimStudioPhoto(id))
    yield* garments.studioPhotoReady(id, { id: studioId, madeWith })
    yield* garments.useStudioPhoto(id, false)
    assert.deepStrictEqual(yield* studio, { status: "Ready", id: studioId, inUse: false })

    assert.isTrue(yield* garments.claimStudioPhoto(id))
    assert.isFalse(yield* garments.claimStudioPhoto(id))
    yield* garments.studioPhotoFailed(id)
    assert.deepStrictEqual(yield* studio, { status: "Failed", id: studioId, inUse: false })

    // A new studio photo was asked for, so it's shown.
    yield* garments.studioPhotoReady(id, { id: studioId, madeWith })
    assert.deepStrictEqual(yield* studio, { status: "Ready", id: studioId, inUse: true })
  }).pipe(Effect.provide(GarmentsPostgres.pipe(Layer.provideMerge(Database)))),
)

it.effect("turns the photo of an older garment into its front", () => {
  const { "0004_add_garment_photos": addGarmentPhotos, ...older } = migrations
  const OlderDatabase = PgliteMigrator.layer({ loader: PgliteMigrator.fromRecord(older) }).pipe(
    Layer.provideMerge(PgliteClient.layer({})),
    Layer.provide(NodeServices.layer),
  )
  return Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      INSERT INTO garments (id, name, studio_status, studio_photo_id, studio_in_use)
      VALUES (${uuid(1)}, 'Shirt', 'Ready', ${uuid(2)}, false)
    `
    yield* addGarmentPhotos
    const list = yield* Garments.pipe(
      Effect.flatMap((garments) => garments.list),
      Effect.provide(GarmentsPostgres),
    )
    // The front keeps the garment's id, where its images are stored.
    const studio = { status: "Ready", id: StudioPhotoId.make(uuid(2)), inUse: false } as const
    assert.deepStrictEqual(list, [
      {
        id: GarmentId.make(uuid(1)),
        name: "Shirt",
        front: { id: PhotoId.make(uuid(1)), studio },
        back: null,
      },
    ])
  }).pipe(Effect.provide(OlderDatabase))
})
