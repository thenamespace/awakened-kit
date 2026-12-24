/** The keys of this server. They are read for each request, because some hosts only have them then. */
export const keys = () => ({
  alchemy: process.env["ALCHEMY_API_KEY"] ?? "",
  openSea: process.env["OPENSEA_API_KEY"] ?? ""
})
