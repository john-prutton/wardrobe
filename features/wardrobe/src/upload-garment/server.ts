import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Multipart from "effect/http/Multipart"
import * as Schema from "effect/Schema"

import { StudioPhotoJobs } from "../create-studio-photo/server.ts"
import { type Garment, GarmentId } from "../Garment.ts"
import { Garments } from "../Garments.ts"
import { ImageStore, originalPhotoKey } from "../ImageStore.ts"
import { PhotoContentType } from "../Photo.ts"
import { UnsupportedPhoto } from "./contract.ts"

const isPhotoContentType = Schema.is(PhotoContentType)

export const makeUploadGarment = Effect.gen(function* () {
  const garments = yield* Garments
  const images = yield* ImageStore
  const studioPhotos = yield* StudioPhotoJobs
  const fs = yield* FileSystem.FileSystem

  return Effect.fn("uploadGarment")(function* ({
    payload: { name, photo },
  }: {
    readonly payload: { readonly name: string; readonly photo: Multipart.PersistedFile }
  }) {
    const { contentType } = photo
    if (!isPhotoContentType(contentType)) return yield* new UnsupportedPhoto({ contentType })

    const garment: Garment = {
      id: GarmentId.make(crypto.randomUUID()),
      name,
      studioPhoto: { _tag: "Pending" },
    }
    const bytes = yield* fs.readFile(photo.path).pipe(Effect.orDie)

    // The photo goes first, so a garment never exists without one.
    yield* images.put(originalPhotoKey(garment.id), { contentType, bytes })
    yield* garments.add(garment)
    yield* studioPhotos.start(garment.id)
    return garment
  })
})
