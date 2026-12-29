import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import * as Component from "effect/ui/Component"
import * as Html from "effect/ui/html/Html"
import * as Query from "effect/ui/Query"

import { WardrobeApi } from "../contract.ts"
import { Garment } from "../Garment.ts"
import { GarmentsTag } from "../GarmentsTag.ts"
import { garmentPhotoUrl } from "../view-garment-photo/contract.ts"

export class BrowseGarmentsFailed extends Schema.TaggedError<
  BrowseGarmentsFailed,
  { readonly brand: unique symbol }
>()("BrowseGarmentsFailed", {}) {}

export class BrowseGarments extends Query.Service<BrowseGarments>()("wardrobe/BrowseGarments", {
  success: Schema.Array(Garment),
  error: BrowseGarmentsFailed,
  staleTime: "1 minute",
  tags: [GarmentsTag],
  // The page shell renders on the server; the browser loads the garments.
  server: false,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(WardrobeApi)
      return () =>
        client.wardrobe.browseGarments().pipe(Effect.mapError(() => new BrowseGarmentsFailed()))
    }),
  )
}

export const GarmentGridNoDeps = Html.component({
  name: "GarmentGrid",
  model: Schema.Null,
  message: Schema.Never,
  queries: { garments: { query: BrowseGarments, args: () => ({}) } },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    AsyncResult.match(h.queries.garments, {
      onInitial: () => h.p("Opening your wardrobe…"),
      onFailure: () => h.p.attr("role", "alert").children("Couldn't load your clothes."),
      onSuccess: ({ value }) =>
        value.length === 0
          ? h.p("Your wardrobe is empty.")
          : h.ul
              .class("garment-grid")
              .attr("aria-label", "Clothes")
              .children(
                value.map((garment) =>
                  h.li.key(garment.id).children(
                    // The name is right below, so the photo needs no alt text.
                    h.img.attrs({ src: garmentPhotoUrl(garment.id), alt: "", loading: "lazy" }),
                    h.span(garment.name),
                  ),
                ),
              ),
    }),
})

export const GarmentGrid = GarmentGridNoDeps.pipe(Component.provide(BrowseGarments.layer))
