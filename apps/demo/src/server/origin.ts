import { getRequestUrl } from "@tanstack/react-start/server"

/** Where this site is, for the links that have to be complete. On Vercel a preview points at the real one, and `SITE_URL` always wins. */
export const origin = (): string => {
  const { SITE_URL: chosen, VERCEL_PROJECT_PRODUCTION_URL: onVercel } = process.env
  if (chosen) return new URL(chosen).origin

  return onVercel
    ? `https://${onVercel}`
    : new URL(getRequestUrl({ xForwardedHost: true, xForwardedProto: true })).origin
}
