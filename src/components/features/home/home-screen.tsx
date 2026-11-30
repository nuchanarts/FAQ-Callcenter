"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { CategoryTabs } from "@/components/features/home/category-tabs";
import { DegradedNotice } from "@/components/features/home/degraded-notice";
import { HeroArt } from "@/components/features/home/hero-art";
import { ImageSearch } from "@/components/features/home/image-search";
import { PopularStrip } from "@/components/features/home/popular-strip";
import { logTopicView } from "@/lib/log-event";
import { SearchBox } from "@/components/features/home/search-box";
import { TopicCard, TopicMeta } from "@/components/features/topic/topic-card";
import { TopicDetail } from "@/components/features/topic/topic-detail";
import type { CategoryId } from "@/domain/categories";
import { FREQUENT_STRIP_LIMIT, POPULAR_BADGE_LIMIT, rankPopular } from "@/domain/popularity";
import { reportFromSearchHref } from "@/domain/report-links";
import { countByCategory, normalizeQuery, searchTopics } from "@/domain/search";
import type { EffectiveTopic } from "@/domain/topics";
import { useDebounce } from "@/hooks/use-debounce";
import { useHotkey } from "@/hooks/use-hotkey";
import { useMediaQuery, WIDE_SCREEN_QUERY } from "@/hooks/use-media-query";
import { th } from "@/i18n/th";

const URL_SYNC_MS = 300;
const NO_COUNTS: Record<string, number> = {};
/** Wide screens show an answer without a click; it counts as a view once it stays this long. */
const AUTO_VIEW_MS = 1500;
const LINK_SCROLL_DELAY_MS = 150;

interface HomeScreenProps {
  topics: EffectiveTopic[];
  degraded?: boolean;
  /** Rendered between the hero search and the topic list (the 3 basic steps). */
  steps?: ReactNode;
  /** From ?q= and ?category= so searches can be shared as links. */
  initialQuery?: string;
  initialCategory?: CategoryId | null;
  /** From ?topic= (a link the team sent): that topic starts open and scrolled into view. */
  initialTopicId?: string | null;
  /** All-time views per topic id (public popularity; report counts are never shown here). */
  viewCounts?: Record<string, number>;
}

/** Mirror search state into the URL without navigating (shareable, survives Back). */
function useUrlSync(query: string, category: CategoryId | null, topicId: string | null) {
  const debouncedQuery = useDebounce(query, URL_SYNC_MS);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = debouncedQuery.trim();
    if (q) params.set("q", q);
    else params.delete("q");
    if (category) params.set("category", category);
    else params.delete("category");
    if (topicId) params.set("topic", topicId);
    else params.delete("topic");
    const search = params.toString();
    const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, "", next);
    }
  }, [debouncedQuery, category, topicId]);
}

/** Viewer home: hero search → 3 basic steps → category chips → topics (US1). */
export function HomeScreen({
  topics,
  degraded = false,
  steps,
  initialQuery = "",
  initialCategory = null,
  initialTopicId = null,
  viewCounts = NO_COUNTS,
}: HomeScreenProps) {
  // A link to a topic that is hidden/deleted just opens the normal home page.
  const [linkedId, setLinkedId] = useState(() =>
    initialTopicId && topics.some((t) => t.id === initialTopicId) ? initialTopicId : null,
  );
  const [query, setQueryState] = useState(initialQuery);
  const [category, setCategoryState] = useState<CategoryId | null>(initialCategory);
  const searchRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  useUrlSync(query, category, linkedId);
  // null until hydrated: CSS decides the layout; then JS adds behaviour/ARIA for the size.
  const wideMatch = useMediaQuery(WIDE_SCREEN_QUERY);
  const wide = wideMatch === true;
  const [selectedId, setSelectedId] = useState<string | null>(linkedId);
  // Accordion: a topic picked from the strip (or opened from a link) is (re)mounted open.
  const [pickedId, setPickedId] = useState<string | null>(linkedId);

  // Once the viewer moves on, the address bar no longer points at the linked topic.
  function setQuery(value: string) {
    setQueryState(value);
    setLinkedId(null);
  }
  function setCategory(value: CategoryId | null) {
    setCategoryState(value);
    setLinkedId(null);
  }

  // Opened from a link: count the view and bring the topic into sight (runs once).
  const openedFromLink = useRef(linkedId);
  useEffect(() => {
    const id = openedFromLink.current;
    if (!id) return;
    logTopicView(id);
    // After the router's own scroll-to-top on load, or it would undo ours.
    const timer = setTimeout(
      () => document.getElementById(`topic-${id}`)?.scrollIntoView?.({ block: "start" }),
      LINK_SCROLL_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, []);

  useHotkey("/", (e) => {
    e.preventDefault();
    searchRef.current?.focus();
  });

  const results = useMemo(
    () => searchTopics(topics, { query: deferredQuery, categoryId: category }),
    [topics, deferredQuery, category],
  );
  const counts = useMemo(() => countByCategory(topics, deferredQuery), [topics, deferredQuery]);
  const total = useMemo(
    () => Object.values(counts).reduce<number>((a, b) => a + (b ?? 0), 0),
    [counts],
  );
  const searching = normalizeQuery(deferredQuery) !== "";

  const selected = results.find((t) => t.id === selectedId) ?? results[0];

  // Wide screens: the answer pane shows a topic without a click (e.g. the first search result).
  // Count it once it has stayed on screen, so typing past intermediate results doesn't count.
  const shownId = wide ? selected?.id : undefined;
  useEffect(() => {
    if (!shownId) return;
    const timer = setTimeout(() => logTopicView(shownId), AUTO_VIEW_MS);
    return () => clearTimeout(timer);
  }, [shownId]);

  const popularIds = useMemo(
    () => new Set(rankPopular(topics, viewCounts, POPULAR_BADGE_LIMIT).map((t) => t.id)),
    [topics, viewCounts],
  );
  const frequent = useMemo(
    () => rankPopular(topics, viewCounts, FREQUENT_STRIP_LIMIT),
    [topics, viewCounts],
  );
  const showFrequent = !searching && category === null && frequent.length > 0;

  /** From the screenshot results: clear any filter that would hide the topic, then open it. */
  function openTopic(id: string) {
    setQuery("");
    setCategory(null);
    pickTopic(id);
  }

  function pickTopic(id: string) {
    logTopicView(id);
    setLinkedId(null);
    setSelectedId(id);
    setPickedId(id);
    // A short wait: clearing the search (openTopic) re-renders the list a moment later.
    setTimeout(
      () =>
        document
          .getElementById(`topic-${id}`)
          ?.scrollIntoView?.({ block: "start", behavior: "smooth" }),
      LINK_SCROLL_DELAY_MS,
    );
  }

  return (
    <>
      <section className="hero-bg overflow-hidden border-b-4 border-hero-edge text-hero-ink">
        <div className="page-width grid items-center gap-6 pt-8 pb-20 lg:grid-cols-[minmax(0,1fr)_22rem] lg:pt-7 lg:pb-16 2xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="min-w-0">
            <h1 className="text-[1.85rem] leading-tight font-bold sm:text-[2.35rem]">
              {th.app.tagline}
            </h1>
            <p className="mt-2 max-w-2xl text-hero-ink/80">{th.app.heroLead}</p>
            <div className="mt-7 flex flex-col gap-3">
              <SearchBox ref={searchRef} value={query} onChange={setQuery} />
              <ImageSearch topics={topics} onOpen={openTopic} onUseText={setQuery} />
            </div>
          </div>
          <HeroArt className="hidden w-full lg:block" />
        </div>
      </section>

      <div className="page-width -mt-12 flex flex-col gap-6 pb-16 lg:-mt-10">
        {steps}
        {degraded && <DegradedNotice />}

        <div className="grid gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] 2xl:grid-cols-[19rem_minmax(0,1fr)] lg:items-start">
          <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
            <h2 className="hidden text-lg font-semibold lg:block">{th.categories.label}</h2>
            <CategoryTabs value={category} counts={counts} total={total} onChange={setCategory} />
          </aside>

          <section aria-labelledby="topics-title" className="flex min-w-0 flex-col gap-4">
            {showFrequent && (
              <PopularStrip topics={frequent} counts={viewCounts} onPick={pickTopic} />
            )}
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="topics-title" className="text-2xl font-semibold">
                {th.search.topicsTitle}
              </h2>
              <p aria-live="polite" className="text-[0.95rem] text-ink-faint">
                {th.search.resultCount(results.length)}
              </p>
            </div>

            {selected ? (
              // CSS decides the layout (no shift after hydration): accordion list below
              // 1280 px, list + answer pane side by side from 1280 px.
              <div className="xl:grid xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] xl:items-start xl:gap-6">
                <div className="overflow-hidden rounded-soft border border-line bg-paper sm:overflow-visible sm:border-0 xl:overflow-hidden xl:border xl:bg-surface">
                  {results.map((t) => (
                    <TopicCard
                      key={t.id === pickedId ? `${t.id}-picked` : t.id}
                      topic={t}
                      defaultOpen={t.id === pickedId}
                      views={viewCounts[t.id]}
                      popular={popularIds.has(t.id)}
                      wide={wide}
                      selected={t.id === selected.id}
                      onSelect={() => {
                        setSelectedId(t.id);
                        if (t.id !== linkedId) setLinkedId(null);
                        logTopicView(t.id);
                      }}
                    />
                  ))}
                </div>
                {wideMatch !== false && (
                  <AnswerPane topic={selected} views={viewCounts[selected.id]} />
                )}
              </div>
            ) : (
              <EmptyState
                title={th.empty.title}
                body={th.empty.body}
                actionLabel={searching ? th.empty.clearSearch : undefined}
                onAction={() => {
                  setQuery("");
                  setCategory(null);
                }}
                secondary={
                  <Link
                    href={searching ? reportFromSearchHref(deferredQuery) : "/report"}
                    className={buttonClass("ghost", "sm")}
                  >
                    {th.empty.goReport}
                  </Link>
                }
              />
            )}
          </section>
        </div>
      </div>
    </>
  );
}

/** Wide screens: the chosen topic's answer beside the list (no expanding one by one). */
function AnswerPane({ topic, views }: { topic: EffectiveTopic; views?: number }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-soft border border-line bg-surface p-6 shadow-raise xl:block"
    >
      <h2 id={headingId} className="text-2xl font-bold">
        {topic.title}
      </h2>
      <div className="mb-5">
        <TopicMeta topic={topic} views={views} />
      </div>
      <TopicDetail topic={topic} />
    </section>
  );
}
