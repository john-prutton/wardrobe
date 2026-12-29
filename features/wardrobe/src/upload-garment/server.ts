import * as Effect from "effect/Effect"
import type * as Multipart from "effect/http/Multipart"

import { StudioPhotoJobs } from "../create-studio-photo/server.ts"
import { type Garment, GarmentId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { makeStoreOriginal } from "../storeOriginal.ts"

export const makeUploadGarment = Effect.gen(function* () {
  const garments = yield* Garments
  const storeOriginal = yield* makeStoreOriginal
  const studioPhotos = yield* StudioPhotoJobs

  return Effect.fn("uploadGarment")(function* ({
    payload: { name, photo },
  }: {
    readonly payload: { readonly name: string; readonly photo: Multipart.PersistedFile }
  }) {
    // The photo goes first, so a garment never exists without one.
    const front = yield* storeOriginal(photo)
    const garment: Garment = {
      id: GarmentId.make(crypto.randomUUID()),
      name,
      front,
      back: null,
    }
    yield* garments.add(garment)
    yield* studioPhotos.start(front.id)
    return garment
  })
})
