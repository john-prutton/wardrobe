import * as Schema from "effect/Schema"
import * as Head from "effect/ui/Head"
import * as Html from "effect/ui/html/Html"
import * as HtmlHead from "effect/ui/html/HtmlHead"
import * as Router from "effect/ui/Router"
import * as UiSchema from "effect/ui/UiSchema"

import { GarmentGrid, GarmentUploader } from "@wardrobe/wardrobe/ui"

import { AppRoute } from "./routes.ts"

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
})

export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage,
}).make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
  ],
  head: () => [Head.title("Wardrobe"), HtmlHead.lang("en")],
  view: (h, model) =>
    h.main(
      h.h1("Wardrobe"),
      ...(model.route._tag === "Wardrobe"
        ? [GarmentUploader(h, {}), GarmentGrid(h, {})]
        : [h.p("Page not found.")]),
    ),
})
