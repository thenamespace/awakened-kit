import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { nitro } from "nitro/vite"
import { defineConfig } from "vite"

export default defineConfig({
  // Nitro sees which host builds it: Vercel, Netlify, Cloudflare, or a Node server when it is none of them.
  plugins: [tailwindcss(), tanstackStart(), nitro(), react()]
})
