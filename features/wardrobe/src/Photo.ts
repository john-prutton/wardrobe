import * as ByteSize from "effect/ByteSize"
import * as Schema from "effect/Schema"

/** The photo formats every browser can display. */
export const PhotoContentType = Schema.Literals(["image/jpeg", "image/png", "image/webp"])
export type PhotoContentType = typeof PhotoContentType.Type

export const maxPhotoSize = ByteSize.mebibytes(20)

export class UnsupportedPhoto extends Schema.TaggedError<
  UnsupportedPhoto,
  { readonly brand: unique symbol }
>()("UnsupportedPhoto", { contentType: Schema.String }) {}
