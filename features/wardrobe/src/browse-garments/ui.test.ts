import { assert, it } from "@effect/vitest"

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import * as Component from "effect/ui/Component"
import * as HtmlLocator from "effect/ui/html/testing/HtmlLocator"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import * as Locator from "effect/ui/testing/Locator"
import * as TestHost from "effect/ui/testing/TestHost"

import { AddBack, AddBackMessage } from "../add-back/ui.ts"
import { ChoosePhoto, ChoosePhotoMessage } from "../choose-photo/ui.ts"
import { CreateStudioPhoto, CreateStudioPhotoMessage } from "../create-studio-photo/ui.ts"
import { type Garment, GarmentId, PhotoId, type StudioPhoto, StudioPhotoId } from "../Garment.ts"
import { BrowseGarments, BrowseGarmentsFailed, GarmentGridNoDeps } from "./ui.ts"

const studioId = StudioPhotoId.make("studio-1")

const shirt = (front: StudioPhoto, back?: StudioPhoto): Garment => ({
  id: GarmentId.make("shirt"),
  name: "White shirt",
  front: { id: PhotoId.make("shirt-front"), studio: front },
  back: back === undefined ? null : { id: PhotoId.make("shirt-back"), studio: back },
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
        AddBack.toLayer(
          Effect.succeed(({ garmentId, photo }) =>
            Effect.sync(() => {
              asked.push(`${photo.name} as back of ${garmentId}`)
              return AddBackMessage.Failed()
            }),
          ),
        ),
        CreateStudioPhoto.toLayer(
          Effect.succeed(({ photoId }) =>
            Effect.sync(() => {
              asked.push(`new studio photo of ${photoId}`)
              return CreateStudioPhotoMessage.Succeeded()
            }),
          ),
        ),
        ChoosePhoto.toLayer(
          Effect.succeed(({ photoId, photo }) =>
            Effect.sync(() => {
              asked.push(`${photo} for ${photoId}`)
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
    yield* play.expect(photo).toHaveAttribute("src", "/api/photos/shirt-front/original")

    current = shirt({ status: "Ready", id: studioId, inUse: true })
    yield* TestClock.adjust("3 seconds")
    yield* play.expect(Locator.text("Making studio photo…")).toBeAbsent()
    yield* play
      .expect(photo)
      .toHaveAttribute("src", "/api/photos/shirt-front/studio-photos/studio-1")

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
    assert.deepStrictEqual(asked, ["new studio photo of shirt-front", "original for shirt-front"])
    yield* play.expect(Locator.text("That didn't work.")).toExist()
  }).pipe(Effect.provide(TestHost.layer()))
})

it.effect("shows the original when that's the choice, and offers the way back", () =>
  Effect.gen(function* () {
    const original = shirt({ status: "Ready", id: studioId, inUse: false })
    const play = yield* HtmlPlay.make(grid(Effect.succeed([original])), {})
    yield* play
      .expect(HtmlLocator.role("presentation"))
      .toHaveAttribute("src", "/api/photos/shirt-front/original")
    yield* play.expect(button("Use studio photo")).toExist()
  }).pipe(Effect.provide(TestHost.layer())),
)

it.effect("has no studio photo buttons while one is being made", () =>
  Effect.gen(function* () {
    const pending = shirt({ status: "Pending", id: studioId, inUse: true })
    const play = yield* HtmlPlay.make(grid(Effect.succeed([pending])), {})
    yield* play.expect(Locator.text("Making studio photo…")).toExist()
    yield* play.expect(button("Try again")).toBeAbsent()
    yield* play.expect(button("Use original")).toBeAbsent()
  }).pipe(Effect.provide(TestHost.layer())),
)

it.effect("keeps each garment's buttons apart", () => {
  const asked: Array<string> = []
  return Effect.gen(function* () {
    const ready = shirt({ status: "Ready", id: studioId, inUse: true })
    const hat: Garment = {
      id: GarmentId.make("hat"),
      name: "Hat",
      front: { id: PhotoId.make("hat-front"), studio: { status: "None", id: null, inUse: true } },
      back: null,
    }
    const play = yield* HtmlPlay.make(grid(Effect.succeed([ready, hat]), asked), {})
    yield* play.click(button("Make studio photo"))
    yield* play.click(button("Try again"))
    assert.deepStrictEqual(asked, [
      "new studio photo of hat-front",
      "new studio photo of shirt-front",
    ])
  }).pipe(Effect.provide(TestHost.layer()))
})

const ready: StudioPhoto = { status: "Ready", id: studioId, inUse: true }

it.effect("flips between the front and the back, each with its own buttons", () => {
  const asked: Array<string> = []
  const photo = HtmlLocator.role("presentation")
  return Effect.gen(function* () {
    const back: StudioPhoto = { status: "None", id: null, inUse: true }
    const play = yield* HtmlPlay.make(grid(Effect.succeed([shirt(ready, back)]), asked), {})
    yield* play.expect(photo).toHaveAttribute("src", studioUrl)
    yield* play.expect(button("Add back")).toBeAbsent()

    yield* play.click(button("Show back"))
    yield* play.expect(photo).toHaveAttribute("src", "/api/photos/shirt-back/original")
    yield* play.click(button("Make studio photo"))
    assert.deepStrictEqual(asked, ["new studio photo of shirt-back"])

    yield* play.click(button("Show front"))
    yield* play.expect(photo).toHaveAttribute("src", studioUrl)
  }).pipe(Effect.provide(TestHost.layer()))
})

const studioUrl = "/api/photos/shirt-front/studio-photos/studio-1"
const backOfShirt = HtmlLocator.role("group", { name: "Back of White shirt" })

it.effect("adds a back, and says when that didn't work", () => {
  const asked: Array<string> = []
  return Effect.gen(function* () {
    const play = yield* HtmlPlay.make(grid(Effect.succeed([shirt(ready)]), asked), {})
    yield* play.drop(backOfShirt, { files: [new File(["x"], "notes.txt", { type: "text/plain" })] })
    yield* play.expect(Locator.text("Photos need to be JPEG, PNG or WebP.")).toExist()
    assert.deepStrictEqual(asked, [])

    yield* play.drop(backOfShirt, { files: [new File(["x"], "back.png", { type: "image/png" })] })
    assert.deepStrictEqual(asked, ["back.png as back of shirt"])
    yield* play.expect(Locator.text("That didn't work.")).toExist()
  }).pipe(Effect.provide(TestHost.layer()))
})

it.effect("keeps checking while only the back is being made", () => {
  let loads = 0
  return Effect.gen(function* () {
    const garment = shirt(ready, { status: "Pending", id: null, inUse: true })
    yield* HtmlPlay.make(
      grid(
        Effect.sync(() => {
          loads++
          return [garment]
        }),
      ),
      {},
    )
    yield* TestClock.adjust("3 seconds")
    assert.isAbove(loads, 1)
  }).pipe(Effect.provide(TestHost.layer()))
})
