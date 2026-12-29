import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"

import { PhotoId, StudioPhotoId } from "../Garment.ts"
import { PhotoContentType } from "../Photo.ts"

export class GarmentPhotoNotFound extends Schema.TaggedError<
  GarmentPhotoNotFound,
  { readonly brand: unique symbol }
>()("GarmentPhotoNotFound", { id: PhotoId }) {}

export const viewGarmentPhoto = HttpApiEndpoint.get(
  "viewGarmentPhoto",
  "/api/photos/:id/original",
  {
    params: { id: PhotoId },
    success: HttpApiSchema.StreamUint8Array({ contentType: PhotoContentType.literals }),
    error: GarmentPhotoNotFound.pipe(HttpApiSchema.status(404)),
  },
)

export const viewStudioPhoto = HttpApiEndpoint.get(
  "viewStudioPhoto",
  "/api/photos/:id/studio-photos/:studioId",
  {
    params: { id: PhotoId, studioId: StudioPhotoId },
    success: HttpApiSchema.StreamUint8Array({ contentType: PhotoContentType.literals }),
    error: GarmentPhotoNotFound.pipe(HttpApiSchema.status(404)),
  },
)

/** Where an `<img>` loads an original photo from. */
export const originalPhotoUrl = (id: PhotoId) => `/api/photos/${encodeURIComponent(id)}/original`

export const studioPhotoUrl = (id: PhotoId, studioId: StudioPhotoId) =>
  `/api/photos/${encodeURIComponent(id)}/studio-photos/${encodeURIComponent(studioId)}`
