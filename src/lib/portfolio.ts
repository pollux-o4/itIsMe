import data from "../data/portfolio.json";
import { portfolioSchema, type Portfolio as Source } from "./portfolio-schema";
import { projectCount } from "./timeline";

/** Stores that ship an app to its users; an extension marketplace or a repository is not one. */
const APP_STORES = new Set(["Google Play", "Microsoft Store", "Snap Store"]);

/** Apps made alone that a reader can install from a store. */
const soloStoreApps = (source: Source) =>
  source.otherProjects.filter(work => work.scope === "solo" && work.links?.some(link => APP_STORES.has(link.label)));

type Metric = NonNullable<Source["highlights"][number]["metric"]>;
/** Strategy per derived highlight: each metric reads the record it summarizes. */
const metrics: Record<Metric, (source: Source) => string> = {
  projects: source => String(projectCount(source.timeline)),
  storeApps: source => `${soloStoreApps(source).length}개`,
};

const resolve = (source: Source) => ({
  ...source,
  highlights: source.highlights.map(item => ({ label: item.label, value: item.value ?? metrics[item.metric!](source) })),
});

export type Portfolio = ReturnType<typeof resolve>;
export const portfolio: Portfolio = resolve(portfolioSchema.parse(data));
