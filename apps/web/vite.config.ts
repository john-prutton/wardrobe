import * as HtmlServerVite from "effect/ui/html/HtmlServerVite"

import { DevToolsVite } from "@effect/ui-devtools/node"

import { defineConfig } from "vite"

export default defineConfig({
  plugins: [HtmlServerVite.plugin({ entry: "/src/entry.server.ts" }), DevToolsVite.plugin()],
})
