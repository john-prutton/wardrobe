import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"

import type { PhotoId, StudioPhotoId } from "./Garment.ts"
import type { PhotoContentType } from "./Photo.ts"

export const ImageKey = Schema.String.pipe(Schema.brand("ImageKey"))
export type ImageKey = typeof ImageKey.Type

// Keys start with "garments" from when a garment had one photo and shared its id.
// Photos from then still have that id, so their images are found without moving.

/** The untouched upload, kept so studio photos can be redone from it. */
export const originalPhotoKey = (id: PhotoId) => ImageKey.make(`garments/${id}/original`)

/** Each studio photo gets its own key, so making a new one never overwrites the last. */
export const studioPhotoKey = (photoId: PhotoId, id: StudioPhotoId) =>
  ImageKey.make(`garments/${photoId}/studio/${id}`)

export interface Image {
  readonly contentType: PhotoContentType
  readonly bytes: Uint8Array
}

export class ImageNotFound extends Schema.TaggedError<
  ImageNotFound,
  { readonly brand: unique symbol }
>()("ImageNotFound", { key: ImageKey }) {}

/** Stores images by key. Where the bytes live is a Layer chosen by the app. */
export class ImageStore extends Context.Service<
  ImageStore,
  {
    readonly put: (key: ImageKey, image: Image) => Effect.Effect<void>
    readonly get: (key: ImageKey) => Effect.Effect<Image, ImageNotFound>
  }
>()("@wardrobe/wardrobe/ImageStore") {
  static readonly layerMemory = Layer.sync(ImageStore, () => {
    const images = new Map<ImageKey, Image>()
    return ImageStore.of({
      put: (key, image) => Effect.sync(() => void images.set(key, image)),
      get: (key) =>
        Effect.suspend(() => {
          const image = images.get(key)
          return image === undefined
            ? Effect.fail(new ImageNotFound({ key }))
            : Effect.succeed(image)
        }),
    })
  })
}
