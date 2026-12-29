import * as Effect from "effect/Effect"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { GarmentId } from "../Garment.ts"
import { ImageStore, originalPhotoKey } from "../ImageStore.ts"
import { GarmentPhotoNotFound } from "./contract.ts"

export const makeViewGarmentPhoto = Effect.gen(function* () {
  const images = yield* ImageStore

  return ({ params: { id } }: { readonly params: { readonly id: GarmentId } }) =>
    images.get(originalPhotoKey(id)).pipe(
      Effect.map(({ bytes, contentType }) =>
        HttpServerResponse.uint8Array(bytes, {
          contentType,
          // An original never changes once it's stored.
          headers: { "cache-control": "private, max-age=31536000, immutable" },
        }),
      ),
      Effect.catchTag("ImageNotFound", () => Effect.fail(new GarmentPhotoNotFound({ id }))),
    )
})
