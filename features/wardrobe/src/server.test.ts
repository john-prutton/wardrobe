import { assert, layer } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"

import { WardrobeApi } from "./contract.ts"
import { type Garment, GarmentId, pendingStudioPhoto, PhotoId } from "./Garment.ts"
import { Garments, ImageStore, StudioPhotographer, WardrobeRoutes } from "./server.ts"
import { StudioPhotoFailed } from "./StudioPhotographer.ts"

// A real HTTP server, so uploads go through actual multipart parsing.
const testLayer = (
  photographer: Layer.Layer<StudioPhotographer>,
  garments: Layer.Layer<Garments> = Garments.layerMemory,
) =>
  HttpRouter.serve(WardrobeRoutes, { disableListenLog: true, disableLogger: true }).pipe(
    Layer.provide([garments, ImageStore.layerMemory, photographer]),
    Layer.provideMerge(NodeHttpServer.layerTest),
  )

const studioBytes = new Uint8Array([7, 8, 9])
const Photographer = Layer.succeed(StudioPhotographer, {
  shoot: () =>
    Effect.succeed({
      image: { contentType: "image/webp", bytes: studioBytes },
      madeWith: { model: "test", promptVersion: "test" },
    }),
})
const BrokenPhotographer = Layer.succeed(StudioPhotographer, {
  shoot: () => Effect.fail(new StudioPhotoFailed({ message: "out of credit" })),
})

/** The only garment, once its studio photo is no longer pending. */
const settledGarment = Effect.gen(function* () {
  const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
  return yield* wardrobe.browseGarments().pipe(
    Effect.repeat({
      until: ([garment]) =>
        garment?.front.studio.status !== "Pending" && garment?.back?.studio.status !== "Pending",
      times: 200,
    }),
    Effect.map(([garment]) => garment!),
  )
})

const backUpload = (photo: Blob) => {
  const payload = new FormData()
  payload.append("photo", photo, "photo")
  return payload
}

const upload = (name: string, photo: Blob) => {
  const payload = new FormData()
  payload.append("name", name)
  payload.append("photo", photo, "photo")
  return payload
}

layer(testLayer(Photographer))("the wardrobe API", (it) => {
  it.effect("an uploaded garment is listed and its photo comes back unchanged", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const bytes = new Uint8Array([1, 2, 3])

      const garment = yield* wardrobe.uploadGarment({
        payload: upload("White shirt", new Blob([bytes], { type: "image/png" })),
      })
      assert.strictEqual(garment.name, "White shirt")
      assert.strictEqual(garment.front.studio.status, "Pending")
      const [listed] = yield* wardrobe.browseGarments()
      assert.strictEqual(listed?.id, garment.id)

      const response = yield* wardrobe.viewGarmentPhoto({
        params: { id: garment.front.id },
        responseMode: "response-only",
      })
      assert.strictEqual(response.headers["content-type"], "image/png")
      assert.deepStrictEqual(new Uint8Array(yield* response.arrayBuffer), bytes)
    }),
  )

  it.effect("a studio photo follows, next to the untouched original", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const { id, studio: made } = (yield* settledGarment).front
      if (made.id === null) return assert.fail("Expected a studio photo")

      const studio = yield* wardrobe.viewStudioPhoto({
        params: { id, studioId: made.id },
        responseMode: "response-only",
      })
      assert.strictEqual(studio.headers["content-type"], "image/webp")
      assert.deepStrictEqual(new Uint8Array(yield* studio.arrayBuffer), studioBytes)

      const original = yield* wardrobe.viewGarmentPhoto({
        params: { id },
        responseMode: "response-only",
      })
      assert.strictEqual(original.headers["content-type"], "image/png")
    }),
  )

  it.effect("either version can be shown, and trying again makes a new one", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const before = (yield* settledGarment).front
      const params = { id: before.id }

      yield* wardrobe.choosePhoto({ params, payload: { photo: "original" } })
      assert.deepStrictEqual((yield* settledGarment).front.studio, {
        ...before.studio,
        inUse: false,
      })

      yield* wardrobe.createStudioPhoto({ params })
      const after = (yield* settledGarment).front
      assert.strictEqual(after.studio.status, "Ready")
      assert.isTrue(after.studio.inUse)
      assert.notStrictEqual(after.studio.id, before.studio.id)
    }),
  )

  it.effect("a garment can get one back, with its own studio photo", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const before = yield* settledGarment
      const params = { id: before.id }
      const bytes = new Uint8Array([4, 5, 6])
      const payload = backUpload(new Blob([bytes], { type: "image/jpeg" }))

      const notes = backUpload(new Blob(["hi"], { type: "text/plain" }))
      const unsupported = yield* Effect.flip(wardrobe.addBack({ params, payload: notes }))
      assert.strictEqual(unsupported._tag, "UnsupportedPhoto")

      yield* wardrobe.addBack({ params, payload })
      const after = yield* settledGarment
      assert.deepStrictEqual(after.front, before.front)
      if (after.back === null) return assert.fail("Expected a back")
      assert.strictEqual(after.back.studio.status, "Ready")
      assert.notStrictEqual(after.back.studio.id, after.front.studio.id)
      const original = yield* wardrobe.viewGarmentPhoto({
        params: { id: after.back.id },
        responseMode: "response-only",
      })
      assert.deepStrictEqual(new Uint8Array(yield* original.arrayBuffer), bytes)

      const second = yield* Effect.flip(wardrobe.addBack({ params, payload }))
      assert.strictEqual(second._tag, "CannotAddBack")
      assert.deepStrictEqual(yield* settledGarment, after)
    }),
  )

  it.effect("rejects a file that isn't a supported photo and adds nothing", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const before = yield* wardrobe.browseGarments()

      const error = yield* Effect.flip(
        wardrobe.uploadGarment({
          payload: upload("Notes", new Blob(["hi"], { type: "text/plain" })),
        }),
      )
      assert.strictEqual(error._tag, "UnsupportedPhoto")
      assert.deepStrictEqual(yield* wardrobe.browseGarments(), before)
    }),
  )

  it.effect("reports a missing photo", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const error = yield* Effect.flip(
        wardrobe.viewGarmentPhoto({ params: { id: PhotoId.make("missing") } }),
      )
      assert.strictEqual(error._tag, "GarmentPhotoNotFound")
    }),
  )
})

layer(testLayer(BrokenPhotographer))("when a studio photo can't be made", (it) => {
  it.effect("the garment stays, marked as failed", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const garment = yield* wardrobe.uploadGarment({
        payload: upload("Coat", new Blob(["x"], { type: "image/png" })),
      })
      assert.deepStrictEqual(yield* settledGarment, {
        ...garment,
        front: { ...garment.front, studio: { ...pendingStudioPhoto, status: "Failed" } },
      })
    }),
  )
})

const interrupted: Garment = {
  id: GarmentId.make("interrupted"),
  name: "Scarf",
  front: { id: PhotoId.make("interrupted-front"), studio: pendingStudioPhoto },
  back: null,
}
const GarmentsAfterRestart = Layer.effect(
  Garments,
  Effect.gen(function* () {
    const garments = yield* Garments
    yield* garments.add(interrupted)
    return garments
  }),
).pipe(Layer.provide(Garments.layerMemory))

layer(testLayer(Photographer, GarmentsAfterRestart))("after a restart", (it) => {
  it.effect("unfinished studio photos are marked as failed, not paid for again", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      assert.deepStrictEqual(yield* wardrobe.browseGarments(), [
        {
          ...interrupted,
          front: { ...interrupted.front, studio: { ...pendingStudioPhoto, status: "Failed" } },
        },
      ])
    }),
  )
})

let shots = 0
const SlowPhotographer = Layer.succeed(StudioPhotographer, {
  shoot: () => Effect.suspend(() => (shots++, Effect.never)),
})

layer(testLayer(SlowPhotographer))("while a studio photo is being made", (it) => {
  it.effect("asking again doesn't pay for a second one", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const { front } = yield* wardrobe.uploadGarment({
        payload: upload("Coat", new Blob(["x"], { type: "image/png" })),
      })
      yield* wardrobe.createStudioPhoto({ params: { id: front.id } })
      yield* wardrobe.createStudioPhoto({ params: { id: PhotoId.make("missing") } })
      assert.strictEqual(shots, 1)
    }),
  )
})
