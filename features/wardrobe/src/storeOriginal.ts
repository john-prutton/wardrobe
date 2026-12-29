import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Multipart from "effect/http/Multipart"
import * as Schema from "effect/Schema"

import { type GarmentPhoto, pendingStudioPhoto, PhotoId } from "./Garment.ts"
import { ImageStore, originalPhotoKey } from "./ImageStore.ts"
import { PhotoContentType, UnsupportedPhoto } from "./Photo.ts"

const isPhotoContentType = Schema.is(PhotoContentType)

/** Stores an uploaded photo untouched, ready to become a side of a garment. */
export const makeStoreOriginal = Effect.gen(function* () {
  const images = yield* ImageStore
  const fs = yield* FileSystem.FileSystem

  return Effect.fn("storeOriginal")(function* ({ contentType, path }: Multipart.PersistedFile) {
    if (!isPhotoContentType(contentType)) return yield* new UnsupportedPhoto({ contentType })
    const bytes = yield* fs.readFile(path).pipe(Effect.orDie)
    const photo: GarmentPhoto = {
      id: PhotoId.make(crypto.randomUUID()),
      studio: pendingStudioPhoto,
    }
    yield* images.put(originalPhotoKey(photo.id), { contentType, bytes })
    return photo
  })
})
