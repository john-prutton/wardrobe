import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import * as Component from "effect/ui/Component"
import * as HtmlLocator from "effect/ui/html/testing/HtmlLocator"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import * as Locator from "effect/ui/testing/Locator"
import * as TestHost from "effect/ui/testing/TestHost"

import { type Garment, GarmentId, StudioPhotoId } from "../Garment.ts"
import { BrowseGarments, BrowseGarmentsFailed, GarmentGridNoDeps } from "./ui.ts"

const shirt = (studioPhoto: Garment["studioPhoto"]): Garment => ({
  id: GarmentId.make("shirt"),
  name: "White shirt",
  studioPhoto,
})

const grid = (result: Effect.Effect<ReadonlyArray<Garment>, BrowseGarmentsFailed>) =>
  GarmentGridNoDeps.pipe(Component.provide(BrowseGarments.toLayer(Effect.succeed(() => result))))

const showsText = (result: Parameters<typeof grid>[0], text: string) =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(grid(result), {})
    yield* play.expect(Locator.text(text)).toExist()
  }).pipe(Effect.provide(TestHost.layer()))

it.effect("shows each garment", () =>
  showsText(Effect.succeed([shirt({ _tag: "None" })]), "White shirt"),
)
it.effect("says when the wardrobe is empty", () =>
  showsText(Effect.succeed([]), "Your wardrobe is empty."),
)
it.effect("says when loading fails", () =>
  showsText(Effect.fail(new BrowseGarmentsFailed()), "Couldn't load your clothes."),
)
it.effect("says when a studio photo couldn't be made", () =>
  showsText(Effect.succeed([shirt({ _tag: "Failed" })]), "Couldn't make a studio photo."),
)

it.effect("swaps in the studio photo once it's ready, then stops checking", () => {
  let loads = 0
  let current = shirt({ _tag: "Pending" })
  const photo = HtmlLocator.role("presentation")
  return Effect.gen(function* () {
    const play = yield* HtmlPlay.make(
      grid(
        Effect.sync(() => {
          loads++
          return [current]
        }),
      ),
      {},
    )
    yield* play.expect(Locator.text("Making studio photo…")).toExist()
    yield* play.expect(photo).toHaveAttribute("src", "/api/garments/shirt/photo")

    current = shirt({ _tag: "Ready", id: StudioPhotoId.make("studio-1") })
    yield* TestClock.adjust("3 seconds")
    yield* play.expect(Locator.text("Making studio photo…")).toBeAbsent()
    yield* play.expect(photo).toHaveAttribute("src", "/api/garments/shirt/studio-photos/studio-1")

    const loadsWhenReady = loads
    yield* TestClock.adjust("30 seconds")
    assert.strictEqual(loads, loadsWhenReady)
  }).pipe(Effect.provide(TestHost.layer()))
})
