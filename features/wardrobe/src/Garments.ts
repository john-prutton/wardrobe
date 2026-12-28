import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { Garment } from "./Garment.ts"

/**
 * The garments in the wardrobe. Slices depend on this service and never learn
 * how garments are stored; storage is a Layer chosen by the app.
 */
export class Garments extends Context.Service<
  Garments,
  {
    /** Every garment, newest first. */
    readonly list: Effect.Effect<ReadonlyArray<Garment>>
  }
>()("@wardrobe/wardrobe/Garments") {}
