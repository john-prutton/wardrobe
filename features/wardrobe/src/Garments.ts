import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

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
    readonly add: (garment: Garment) => Effect.Effect<void>
  }
>()("@wardrobe/wardrobe/Garments") {
  static readonly layerMemory = Layer.sync(Garments, () => {
    const garments: Array<Garment> = []
    return Garments.of({
      list: Effect.sync(() => [...garments]),
      add: (garment) => Effect.sync(() => void garments.unshift(garment)),
    })
  })
}
