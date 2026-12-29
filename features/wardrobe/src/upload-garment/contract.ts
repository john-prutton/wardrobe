import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Multipart from "effect/http/Multipart"
import * as Schema from "effect/Schema"

import { Garment } from "../Garment.ts"
import { maxPhotoSize } from "../Photo.ts"

export class UnsupportedPhoto extends Schema.TaggedError<
  UnsupportedPhoto,
  { readonly brand: unique symbol }
>()("UnsupportedPhoto", { contentType: Schema.String }) {}

export const uploadGarment = HttpApiEndpoint.post("uploadGarment", "/api/garments", {
  payload: Schema.Struct({
    name: Schema.NonEmptyString,
    photo: Multipart.SingleFileSchema,
  }).pipe(HttpApiSchema.asMultipart({ maxFileSize: maxPhotoSize })),
  success: Garment,
  error: UnsupportedPhoto.pipe(HttpApiSchema.status(415)),
})
