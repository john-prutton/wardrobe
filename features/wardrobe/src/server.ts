import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"

import { makeBrowseGarments } from "./browse-garments/server.ts"
import { WardrobeApi } from "./contract.ts"

export { Garments } from "./Garments.ts"

export const WardrobeHandlers = HttpApiBuilder.group(
  WardrobeApi,
  "wardrobe",
  Effect.fn(function* (handlers) {
    return handlers.handle("browseGarments", yield* makeBrowseGarments)
  }),
)

export const WardrobeRoutes = HttpApiBuilder.layer(WardrobeApi).pipe(
  Layer.provide(WardrobeHandlers),
)
