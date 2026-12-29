import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"

import { GarmentId, StudioPhotoId } from "../Garment.ts"
import { PhotoContentType } from "../Photo.ts"

export class GarmentPhotoNotFound extends Schema.TaggedError<
  GarmentPhotoNotFound,
  { readonly brand: unique symbol }
>()("GarmentPhotoNotFound", { id: GarmentId }) {}

export const viewGarmentPhoto = HttpApiEndpoint.get("viewGarmentPhoto", "/api/garments/:id/photo", {
  params: { id: GarmentId },
  success: HttpApiSchema.StreamUint8Array({ contentType: PhotoContentType.literals }),
  error: GarmentPhotoNotFound.pipe(HttpApiSchema.status(404)),
})

export const viewStudioPhoto = HttpApiEndpoint.get(
  "viewStudioPhoto",
  "/api/garments/:id/studio-photos/:photoId",
  {
    params: { id: GarmentId, photoId: StudioPhotoId },
    success: HttpApiSchema.StreamUint8Array({ contentType: PhotoContentType.literals }),
    error: GarmentPhotoNotFound.pipe(HttpApiSchema.status(404)),
  },
)

/** Where an `<img>` loads a garment's original photo from. */
export const garmentPhotoUrl = (id: GarmentId) => `/api/garments/${encodeURIComponent(id)}/photo`

export const studioPhotoUrl = (id: GarmentId, photoId: StudioPhotoId) =>
  `/api/garments/${encodeURIComponent(id)}/studio-photos/${encodeURIComponent(photoId)}`
