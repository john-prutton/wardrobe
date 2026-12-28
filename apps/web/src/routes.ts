import * as Route from "effect/ui/Route"

export const AppRoute = Route.union({
  Wardrobe: Route.make("/"),
  NotFound: Route.make("/*"),
})
export type AppRoute = typeof AppRoute.Type
