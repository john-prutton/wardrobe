import { assert, layer } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"

import { WardrobeApi } from "./contract.ts"
import { GarmentId } from "./Garment.ts"
import { Garments, ImageStore, WardrobeRoutes } from "./server.ts"

// A real HTTP server, so uploads go through actual multipart parsing.
const TestLayer = HttpRouter.serve(WardrobeRoutes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(
  Layer.provide([Garments.layerMemory, ImageStore.layerMemory]),
  Layer.provideMerge(NodeHttpServer.layerTest),
)

const upload = (name: string, photo: Blob) => {
  const payload = new FormData()
  payload.append("name", name)
  payload.append("photo", photo, "photo")
  return payload
}

layer(TestLayer)("the wardrobe API", (it) => {
  it.effect("an uploaded garment is listed and its photo comes back unchanged", () =>
    Effect.gen(function* () {
      const { wardrobe } = yield* HttpApiClient.make(WardrobeApi)
      const bytes = new Uint8Array([1, 2, 3])

      const garment = yield* wardrobe.uploadGarment({
        payload: upload("White shirt", new Blob([bytes], { type: "image/png" })),
      })
      assert.strictEqual(garment.name, "White shirt")
      assert.deepStrictEqual(yield* wardrobe.browseGarments(), [garment])

      const response = yield* wardrobe.viewGarmentPhoto({
        params: { id: garment.id },
        responseMode: "response-only",
      })
      assert.strictEqual(response.headers["content-type"], "image/png")
      assert.deepStrictEqual(new Uint8Array(yield* response.arrayBuffer), bytes)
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
        wardrobe.viewGarmentPhoto({ params: { id: GarmentId.make("missing") } }),
      )
      assert.strictEqual(error._tag, "GarmentPhotoNotFound")
    }),
  )
})
