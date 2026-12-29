import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import * as Component from "effect/ui/Component"
import * as HtmlLocator from "effect/ui/html/testing/HtmlLocator"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import * as Locator from "effect/ui/testing/Locator"
import * as TestHost from "effect/ui/testing/TestHost"

import { ChoosePhoto, ChoosePhotoMessage } from "../choose-photo/ui.ts"
import { CreateStudioPhoto, CreateStudioPhotoMessage } from "../create-studio-photo/ui.ts"
import { type Garment, GarmentId, StudioPhotoId } from "../Garment.ts"
import { BrowseGarments, BrowseGarmentsFailed, GarmentGridNoDeps } from "./ui.ts"

const studioId = StudioPhotoId.make("studio-1")

const shirt = (studioPhoto: Garment["studioPhoto"]): Garment => ({
  id: GarmentId.make("shirt"),
  name: "White shirt",
  studioPhoto,
})

/** A grid whose buttons do nothing but note what they asked for. */
const grid = (
  result: Effect.Effect<ReadonlyArray<Garment>, BrowseGarmentsFailed>,
  asked: Array<string> = [],
) =>
  GarmentGridNoDeps.pipe(
    Component.provide(
      Layer.mergeAll(
        BrowseGarments.toLayer(Effect.succeed(() => result)),
        CreateStudioPhoto.toLayer(
          Effect.succeed(({ garmentId }) =>
            Effect.sync(() => {
              asked.push(`new studio photo of ${garmentId}`)
              return CreateStudioPhotoMessage.Succeeded()
            }),
          ),
        ),
        ChoosePhoto.toLayer(
          Effect.succeed(({ garmentId, photo }) =>
            Effect.sync(() => {
              asked.push(`${photo} for ${garmentId}`)
              return ChoosePhotoMessage.Failed()
            }),
          ),
        ),
      ),
    ),
  )

const showsText = (result: Parameters<typeof grid>[0], text: string) =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(grid(result), {})
    yield* play.expect(Locator.text(text)).toExist()
  }).pipe(Effect.provide(TestHost.layer()))

it.effect("shows each garment", () =>
  showsText(Effect.succeed([shirt({ status: "None", id: null, inUse: true })]), "White shirt"),
)
it.effect("says when the wardrobe is empty", () =>
  showsText(Effect.succeed([]), "Your wardrobe is empty."),
)
it.effect("says when loading fails", () =>
  showsText(Effect.fail(new BrowseGarmentsFailed()), "Couldn't load your clothes."),
)
it.effect("says when a studio photo couldn't be made", () =>
  showsText(
    Effect.succeed([shirt({ status: "Failed", id: null, inUse: true })]),
    "Couldn't make a studio photo.",
  ),
)

it.effect("swaps in the studio photo once it's ready, then stops checking", () => {
  let loads = 0
  let current = shirt({ status: "Pending", id: null, inUse: true })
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

    current = shirt({ status: "Ready", id: studioId, inUse: true })
    yield* TestClock.adjust("3 seconds")
    yield* play.expect(Locator.text("Making studio photo…")).toBeAbsent()
    yield* play.expect(photo).toHaveAttribute("src", "/api/garments/shirt/studio-photos/studio-1")

    const loadsWhenReady = loads
    yield* TestClock.adjust("30 seconds")
    assert.strictEqual(loads, loadsWhenReady)
  }).pipe(Effect.provide(TestHost.layer()))
})

const button = (name: string) => HtmlLocator.role("button", { name })

it.effect("offers a new try and the original for a studio photo", () => {
  const asked: Array<string> = []
  return Effect.gen(function* () {
    const ready = shirt({ status: "Ready", id: studioId, inUse: true })
    const play = yield* HtmlPlay.make(grid(Effect.succeed([ready]), asked), {})
    yield* play.click(button("Try again"))
    yield* play.click(button("Use original"))
    assert.deepStrictEqual(asked, ["new studio photo of shirt", "original for shirt"])
    yield* play.expect(Locator.text("That didn't work.")).toExist()
  }).pipe(Effect.provide(TestHost.layer()))
})

it.effect("shows the original when that's the choice, and offers the way back", () =>
  Effect.gen(function* () {
    const original = shirt({ status: "Ready", id: studioId, inUse: false })
    const play = yield* HtmlPlay.make(grid(Effect.succeed([original])), {})
    yield* play
      .expect(HtmlLocator.role("presentation"))
      .toHaveAttribute("src", "/api/garments/shirt/photo")
    yield* play.expect(button("Use studio photo")).toExist()
  }).pipe(Effect.provide(TestHost.layer())),
)

it.effect("has no buttons while a studio photo is being made", () =>
  Effect.gen(function* () {
    const pending = shirt({ status: "Pending", id: studioId, inUse: true })
    const play = yield* HtmlPlay.make(grid(Effect.succeed([pending])), {})
    yield* play.expect(Locator.text("Making studio photo…")).toExist()
    yield* play.expect(HtmlLocator.role("button")).toBeAbsent()
  }).pipe(Effect.provide(TestHost.layer())),
)

it.effect("keeps each garment's buttons apart", () => {
  const asked: Array<string> = []
  return Effect.gen(function* () {
    const ready = shirt({ status: "Ready", id: studioId, inUse: true })
    const hat: Garment = {
      id: GarmentId.make("hat"),
      name: "Hat",
      studioPhoto: { status: "None", id: null, inUse: true },
    }
    const play = yield* HtmlPlay.make(grid(Effect.succeed([ready, hat]), asked), {})
    yield* play.click(button("Make studio photo"))
    yield* play.click(button("Try again"))
    assert.deepStrictEqual(asked, ["new studio photo of hat", "new studio photo of shirt"])
  }).pipe(Effect.provide(TestHost.layer()))
})
