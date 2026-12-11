/** Public facts about the site, shared by metadata, sitemap, robots and the social image. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const SITE_NAME = "Anveshan";
export const SITE_TITLE = "Anveshan: AI research reports with a source for every line";
export const SITE_DESCRIPTION =
  "Ask any question and get a clear, cited research report in minutes. Anveshan reads books, articles and research papers, " +
  "checks every claim against its source, and labels what is well supported. Free, no card needed.";
