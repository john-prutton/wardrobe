import * as Effect from "effect/Effect"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { GarmentId, StudioPhotoId } from "../Garment.ts"
import { type ImageKey, ImageStore, originalPhotoKey, studioPhotoKey } from "../ImageStore.ts"
import { GarmentPhotoNotFound } from "./contract.ts"

const makeViewPhoto = Effect.gen(function* () {
  const images = yield* ImageStore

  return (id: GarmentId, key: ImageKey) =>
    images.get(key).pipe(
      Effect.map(({ bytes, contentType }) =>
        HttpServerResponse.uint8Array(bytes, {
          contentType,
          // The photo behind a key never changes once it's stored.
          headers: { "cache-control": "private, max-age=31536000, immutable" },
        }),
      ),
      Effect.catchTag("ImageNotFound", () => Effect.fail(new GarmentPhotoNotFound({ id }))),
    )
})

export const makeViewGarmentPhoto = Effect.map(
  makeViewPhoto,
  (view) =>
    ({ params: { id } }: { readonly params: { readonly id: GarmentId } }) =>
      view(id, originalPhotoKey(id)),
)

export const makeViewStudioPhoto = Effect.map(
  makeViewPhoto,
  (view) =>
    ({
      params: { id, photoId },
    }: {
      readonly params: { readonly id: GarmentId; readonly photoId: StudioPhotoId }
    }) =>
      view(id, studioPhotoKey(id, photoId)),
)
