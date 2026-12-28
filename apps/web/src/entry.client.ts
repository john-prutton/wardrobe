import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import * as BrowserRouter from "effect/ui/html/BrowserRouter"
import * as HtmlHydrate from "effect/ui/html/HtmlHydrate"
import * as Router from "effect/ui/Router"

import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"

const Main = HtmlHydrate.hydrate(
  App,
  Router.props(AppRoute),
  document.getElementById("app")!,
  JSON.parse(document.getElementById("state")!.textContent),
).pipe(Layer.provide([BrowserRouter.layer({ routes: AppRoute }), FetchHttpClient.layer]))

Layer.launch(Main).pipe(Effect.runFork)
