import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as HttpServer from "effect/http/HttpServer"
import * as Layer from "effect/Layer"

import { WardrobeApi } from "../contract.ts"
import { GarmentId } from "../Garment.ts"
import { Garments, WardrobeHandlers } from "../server.ts"

const shirt = { id: GarmentId.make("shirt"), name: "White shirt" }

const TestLayer = Layer.mergeAll(
  WardrobeHandlers.pipe(
    Layer.provide(Layer.succeed(Garments, Garments.of({ list: Effect.succeed([shirt]) }))),
  ),
  HttpServer.layerServices,
)

it.effect("returns the garments over HTTP", () =>
  Effect.gen(function* () {
    const client = yield* HttpApiTest.groups(WardrobeApi, ["wardrobe"])
    assert.deepStrictEqual(yield* client.wardrobe.browseGarments(), [shirt])
  }).pipe(Effect.provide(TestLayer)),
)
