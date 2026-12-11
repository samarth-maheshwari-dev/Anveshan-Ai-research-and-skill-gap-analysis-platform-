import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

/** Search engines may read the public pages; the signed-in area is private to each user. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/research", "/skills", "/settings", "/api"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
