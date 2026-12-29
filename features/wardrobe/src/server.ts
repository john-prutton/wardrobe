import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"

import { makeAddBack } from "./add-back/server.ts"
import { makeBrowseGarments } from "./browse-garments/server.ts"
import { makeChoosePhoto } from "./choose-photo/server.ts"
import { WardrobeApi } from "./contract.ts"
import { makeCreateStudioPhoto, StudioPhotoJobs } from "./create-studio-photo/server.ts"
import { makeUploadGarment } from "./upload-garment/server.ts"
import { makeViewGarmentPhoto, makeViewStudioPhoto } from "./view-garment-photo/server.ts"

export { Garments } from "./Garments.ts"
export { ImageStore } from "./ImageStore.ts"
export { StudioPhotographer } from "./StudioPhotographer.ts"

export const WardrobeHandlers = HttpApiBuilder.group(
  WardrobeApi,
  "wardrobe",
  Effect.fn(function* (handlers) {
    return handlers
      .handle("browseGarments", yield* makeBrowseGarments)
      .handle("uploadGarment", yield* makeUploadGarment)
      .handle("addBack", yield* makeAddBack)
      .handle("viewGarmentPhoto", yield* makeViewGarmentPhoto)
      .handle("viewStudioPhoto", yield* makeViewStudioPhoto)
      .handle("createStudioPhoto", yield* makeCreateStudioPhoto)
      .handle("choosePhoto", yield* makeChoosePhoto)
  }),
)

export const WardrobeRoutes = HttpApiBuilder.layer(WardrobeApi).pipe(
  Layer.provide(WardrobeHandlers),
  Layer.provide(StudioPhotoJobs.layer),
)
