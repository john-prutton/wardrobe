/// <reference types="effect/ui/html/HtmlServerViteDocument" />
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpServer from "effect/http/HttpServer"
import * as Layer from "effect/Layer"
import * as HtmlServerHttp from "effect/ui/html/HtmlServerHttp"

import { GarmentsPostgres } from "@wardrobe/wardrobe/postgres"
import { WardrobeRoutes } from "@wardrobe/wardrobe/server"

import { document } from "virtual:effect/ui/document"

import { App } from "./App.ts"
import { Database } from "./Database.ts"
import { AppRoute } from "./routes.ts"

const Api = WardrobeRoutes.pipe(
  Layer.provide(GarmentsPostgres),
  Layer.provide(Database),
  Layer.provide(HttpServer.layerServices),
)

const Pages = HtmlServerHttp.layerHttp(App, { routes: AppRoute, document }).pipe(
  Layer.provide(FetchHttpClient.layer),
)

export default Layer.mergeAll(Api, Pages)

export const prerender = []
