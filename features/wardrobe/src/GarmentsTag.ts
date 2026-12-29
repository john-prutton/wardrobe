import * as Query from "effect/ui/Query"

/** Queries that show garments carry this tag; Commands that change garments invalidate it. */
export const GarmentsTag = Query.Tag("garments")
