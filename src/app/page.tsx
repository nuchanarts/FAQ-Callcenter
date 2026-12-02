import type { Metadata } from "next";
import { BasicSteps } from "@/components/features/home/basic-steps";
import { HomeScreen } from "@/components/features/home/home-screen";
import { SiteHeader } from "@/components/features/layout/site-header";
import { LatestNewsBanner } from "@/components/features/manuals/latest-news-banner";
import { SEARCH_MAX_LENGTH } from "@/domain/search";
import { statsService, taxonomyService, topicService } from "@/services";
import { getManualLibrary } from "@/services/manual-service";

// Admin edits must reach viewers immediately (saving = publishing).
export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    topic?: string | string[];
  }>;
}

/** A link to one topic (?topic=) previews in LINE with that topic's title. */
export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  const { topic } = await searchParams;
  if (typeof topic !== "string") return {};
  const found = await topicService().findPublicTopic(topic);
  return found ? { title: found.title } : {};
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ topics, degraded }, params, manuals, taxonomy, viewCounts] = await Promise.all([
    topicService().getPublicTopics(),
    searchParams,
    getManualLibrary(),
    taxonomyService().getTaxonomy(),
    // Never throws: unreadable counters just mean no counts/badges this render.
    statsService().getViewCounts(),
  ]);
  const q = typeof params.q === "string" ? params.q.slice(0, SEARCH_MAX_LENGTH) : "";
  const requested = typeof params.category === "string" ? params.category : null;
  const category = taxonomy.categories.some((c) => c.id === requested) ? requested : null;
  return (
    <>
      <SiteHeader />
      <main id="main">
        <HomeScreen
          topics={topics}
          degraded={degraded}
          steps={
            <>
              <BasicSteps />
              <LatestNewsBanner news={manuals.library.news[0]} />
            </>
          }
          initialQuery={q}
          initialCategory={category}
          initialTopicId={typeof params.topic === "string" ? params.topic : null}
          viewCounts={viewCounts}
        />
      </main>
    </>
  );
}
