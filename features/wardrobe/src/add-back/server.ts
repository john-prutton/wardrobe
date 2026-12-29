import * as Effect from "effect/Effect"
import type * as Multipart from "effect/http/Multipart"

import { StudioPhotoJobs } from "../create-studio-photo/server.ts"
import type { GarmentId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { makeStoreOriginal } from "../storeOriginal.ts"
import { CannotAddBack } from "./contract.ts"

export const makeAddBack = Effect.gen(function* () {
  const garments = yield* Garments
  const storeOriginal = yield* makeStoreOriginal
  const studioPhotos = yield* StudioPhotoJobs

  return Effect.fn("addBack")(function* ({
    params: { id },
    payload: { photo },
  }: {
    readonly params: { readonly id: GarmentId }
    readonly payload: { readonly photo: Multipart.PersistedFile }
  }) {
    const back = yield* storeOriginal(photo)
    // Only a back that was really added gets a studio photo, since those cost money.
    if (!(yield* garments.addBack(id, back))) return yield* new CannotAddBack({ id })
    yield* studioPhotos.start(back.id)
  })
})
