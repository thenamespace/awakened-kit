import { pages, type Path, siteName } from "./pages.ts"

const repository = "https://github.com/thenamespace/awakened-kit"

/** The site and this page, for search engines. */
const dataOf = (origin: string, path: Path) => {
  const { description, image, title } = pages[path]
  const url = new URL(path, origin).href
  const site = { "@id": `${origin}/#site` }
  const app = { "@id": `${origin}/#app` }

  return {
    "@context": "https://schema.org",
    "@graph": [
      { ...site, "@type": "WebSite", name: siteName, url: `${origin}/`, inLanguage: "en" },
      {
        ...app,
        "@type": "WebApplication",
        name: siteName,
        url: `${origin}/`,
        description: pages["/"].description,
        applicationCategory: "DesignApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript and WebGPU",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
        image: `${origin}${pages["/"].image}`,
        sameAs: repository
      },
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: title,
        description,
        inLanguage: "en",
        isPartOf: site,
        about: app,
        primaryImageOfPage: { "@type": "ImageObject", url: `${origin}${image}`, width: 1200, height: 630 },
        ...path !== "/" && {
          breadcrumb: {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: siteName, item: `${origin}/` },
              { "@type": "ListItem", position: 2, name: title, item: url }
            ]
          }
        }
      }
    ]
  }
}

/** What a page says about itself: to search engines, and to whoever shows a link to it. */
export const headOf = (origin: string, path: Path) => {
  const { description, image, imageText, title } = pages[path]
  const url = new URL(path, origin).href
  const picture = `${origin}${image}`

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: siteName },
      { property: "og:locale", content: "en_US" },
      { property: "og:url", content: url },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: picture },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: imageText },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: picture },
      { name: "twitter:image:alt", content: imageText },
      { "script:ld+json": dataOf(origin, path) }
    ],
    links: [{ rel: "canonical", href: url }]
  }
}
