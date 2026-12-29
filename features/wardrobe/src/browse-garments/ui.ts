import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Layer from "effect/Layer"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import * as Component from "effect/ui/Component"
import * as Html from "effect/ui/html/Html"
import * as Query from "effect/ui/Query"
import * as UiSchema from "effect/ui/UiSchema"

import { AddBack, AddBackButtonNoDeps } from "../add-back/ui.ts"
import { ChoosePhoto, ChoosePhotoButtonNoDeps } from "../choose-photo/ui.ts"
import { WardrobeApi } from "../contract.ts"
import { CreateStudioPhoto, CreateStudioPhotoButtonNoDeps } from "../create-studio-photo/ui.ts"
import { Garment, type GarmentPhoto, type StudioPhoto } from "../Garment.ts"
import { GarmentsTag } from "../GarmentsTag.ts"
import { originalPhotoUrl, studioPhotoUrl } from "../view-garment-photo/contract.ts"

export class BrowseGarmentsFailed extends Schema.TaggedError<
  BrowseGarmentsFailed,
  { readonly brand: unique symbol }
>()("BrowseGarmentsFailed", {}) {}

export class BrowseGarments extends Query.Service<BrowseGarments>()("wardrobe/BrowseGarments", {
  success: Schema.Array(Garment),
  error: BrowseGarmentsFailed,
  staleTime: "1 minute",
  tags: [GarmentsTag],
  // Studio photos are made in the background, so look again until they're done.
  refetchInterval: (result) =>
    AsyncResult.isSuccess(result) &&
    result.value.some(
      ({ front, back }) => front.studio.status === "Pending" || back?.studio.status === "Pending",
    )
      ? "3 seconds"
      : undefined,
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

const photoUrl = ({ id, studio }: GarmentPhoto) =>
  studio.inUse && studio.id !== null ? studioPhotoUrl(id, studio.id) : originalPhotoUrl(id)

const studioNotes: Partial<Record<StudioPhoto["status"], string>> = {
  Pending: "Making studio photo…",
  Failed: "Couldn't make a studio photo.",
}

const GarmentCardMessage = UiSchema.TaggedEnum({ Flipped: {} })

/** A garment, front first. Everything below the name is about the side you see. */
const GarmentCard = Html.component({
  name: "GarmentCard",
  props: Schema.Struct({ garment: Garment }),
  model: Schema.Struct({ flipped: Schema.Boolean }),
  message: GarmentCardMessage,
}).make({
  init: () => ({ flipped: false }),
  update: { Flipped: ($) => $.evolve({ flipped: (flipped) => !flipped }) },
  view: (h, model) => {
    const { id, name, front, back } = h.props.garment
    const shown = model.flipped && back !== null ? back : front
    const { studio } = shown
    return h.li.children(
      // The name is right below, so the photo needs no alt text.
      h.img.attrs({ src: photoUrl(shown), alt: "", loading: "lazy" }),
      h.span(name),
      studioNotes[studio.status] !== undefined && h.small(studioNotes[studio.status]),
      h.div.class("garment-actions").children(
        back === null
          ? AddBackButtonNoDeps(h, { key: "add-back", props: { garmentId: id, garmentName: name } })
          : h.button
              .key("flip")
              .attrs({ type: "button" })
              .on("click", GarmentCardMessage.Flipped())
              .children(shown === back ? "Show front" : "Show back"),
        studio.status !== "Pending" &&
          CreateStudioPhotoButtonNoDeps(h, {
            key: `create-${shown.id}`,
            props: {
              photoId: shown.id,
              label: studio.status === "None" ? "Make studio photo" : "Try again",
            },
          }),
        studio.status !== "Pending" &&
          studio.id !== null &&
          ChoosePhotoButtonNoDeps(h, {
            key: `choose-${shown.id}`,
            props: { photoId: shown.id, photo: studio.inUse ? "original" : "studio" },
          }),
      ),
    )
  },
})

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
                value.map((garment) => GarmentCard(h, { key: garment.id, props: { garment } })),
              ),
    }),
})

export const GarmentGrid = GarmentGridNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(BrowseGarments.layer, AddBack.layer, CreateStudioPhoto.layer, ChoosePhoto.layer),
  ),
)
