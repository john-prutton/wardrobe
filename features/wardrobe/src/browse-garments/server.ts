import * as Effect from "effect/Effect"

import { Garments } from "../Garments.ts"

export const makeBrowseGarments = Effect.gen(function* () {
  const garments = yield* Garments
  return () => garments.list
})
