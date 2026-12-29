import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Multipart from "effect/http/Multipart"
import * as Schema from "effect/Schema"

import { GarmentId } from "../Garment.ts"
import { maxPhotoSize, UnsupportedPhoto } from "../Photo.ts"

/** The garment already has a back, or doesn't exist. */
export class CannotAddBack extends Schema.TaggedError<
  CannotAddBack,
  { readonly brand: unique symbol }
>()("CannotAddBack", { id: GarmentId }) {}

export const addBack = HttpApiEndpoint.post("addBack", "/api/garments/:id/back", {
  params: { id: GarmentId },
  payload: Schema.Struct({ photo: Multipart.SingleFileSchema }).pipe(
    HttpApiSchema.asMultipart({ maxFileSize: maxPhotoSize }),
  ),
  success: HttpApiSchema.NoContent,
  error: [
    UnsupportedPhoto.pipe(HttpApiSchema.status(415)),
    CannotAddBack.pipe(HttpApiSchema.status(409)),
  ],
})
