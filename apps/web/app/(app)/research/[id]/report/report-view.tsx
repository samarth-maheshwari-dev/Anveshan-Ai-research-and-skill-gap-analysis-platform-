"use client";

import { ArrowLeft, Download, FileText, History, X } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Alert } from "@/components/anveshan/alert";
import { ErrorLine } from "@/components/anveshan/error-line";
import { EvidenceBar } from "@/components/anveshan/evidence-bar";
import { CitationPanel } from "@/components/report/citation-panel";
import { ReportContext } from "@/components/report/report-context";
import { ExplorerInvite, ExplorerTabs, ReportExplorer, asView, type ExplorerView } from "@/components/report/report-explorer";
import type { GraphPlace } from "@/components/report/report-graph";
import { SectionEditor } from "@/components/report/section-editor";
import { TipTapView } from "@/components/report/tiptap-view";
import { ReportVisuals } from "@/components/report/report-visuals";
import { VersionsPanel } from "@/components/report/versions-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Overline, Skeleton } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import { useReport } from "@/lib/api/hooks/reports";
import { exportUrl } from "@/lib/env";
import { runHref, useRun } from "@/lib/api/hooks/runs";
import { GENERATED_SECTIONS, countLabels } from "@/lib/report";
import { parsePath } from "@/lib/report-cards";
import { cn } from "@/lib/utils";

type Aside = { kind: "citation"; claimId: string } | { kind: "versions" } | null;

/**
 * S-08 Report Studio (Module F): evidence summary first, then the sections — editable with citation atoms, except the
 * Conflicts and References that code builds — and a side panel with the exact passage behind a citation or the
 * version history. Above it, three ways in: Read, Flashcards (the report as a story + quiz) and the Graph (parts →
 * claims → sources as flipping glass cards, or the web of sources backing and disputing each other) — kept in the URL
 * (`?view=cards&card=…`, `?view=graph&path=…&card=…`), so a card or a place on the graph can be shared.
 */
export function ReportView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const run = useRun(id);
  const reportId = run.data?.reportId;
  const report = useReport(reportId);
  const status = run.data?.status;
  const [aside, setAside] = useState<Aside>(null);
  const [epoch, setEpoch] = useState(0);
  const [refreshes, setRefreshes] = useState<Record<string, { runId: string; before: string | undefined }>>({});
  const pathname = usePathname();
  const params = useSearchParams();
  const view = asView(params.get("view"));
  const [deck, setDeck] = useState(() => ({ cardId: params.get("card"), key: 0 }));

  const graphPath = useMemo(() => parsePath(params.get("path")), [params]);

  /** Writes the explorer state to the URL: a view change is a history step (Back returns), turning a card is not. */
  const setUrl = useCallback(
    (next: { view: ExplorerView; card?: string | null; focus?: string | null; path?: readonly string[] | null }, push = false) => {
      const q = new URLSearchParams();
      if (next.view !== "read") q.set("view", next.view);
      if (next.path?.length) q.set("path", next.path.join("."));
      if (next.card) q.set("card", next.card);
      if (next.focus) q.set("focus", next.focus);
      const href = q.size ? `${pathname}?${q.toString()}` : pathname;
      window.history[push ? "pushState" : "replaceState"](null, "", href);
    },
    [pathname],
  );
  const switchView = useCallback(
    (v: ExplorerView) => {
      setAside(null);
      setUrl({ view: v }, true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setUrl],
  );
  const openCard = useCallback(
    (cardId: string) => {
      setDeck((d) => ({ cardId, key: d.key + 1 }));
      setUrl({ view: "cards", card: cardId }, true);
    },
    [setUrl],
  );
  /** From a card back into the report: switch to Read, then scroll to the spot once it is drawn. */
  const readAt = useCallback(
    (selector: string, then?: () => void) => {
      setUrl({ view: "read" }, true);
      then?.();
      window.setTimeout(() => document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    },
    [setUrl],
  );

  useEffect(() => {
    if (status && status !== "COMPLETED") router.replace(runHref(id, status));
  }, [status, id, router]);

  useEffect(() => {
    if (!aside) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAside(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aside]);

  const openCitation = useCallback((claimId: string) => setAside({ kind: "citation", claimId }), []);
  /** Turning a card updates the URL and remembers it (same deck key), so coming back to Flashcards opens that card. */
  const onCardChange = useCallback(
    (card: string) => {
      setUrl({ view: "cards", card });
      setDeck((d) => (d.cardId === card ? d : { ...d, cardId: card }));
    },
    [setUrl],
  );
  const onFocusChange = useCallback((focus: string | null) => setUrl({ view: "web", focus }), [setUrl]);
  /** The graph's branch and open card live in the URL; opening a card is a history step, so Back closes it. */
  const onGraphChange = useCallback((place: GraphPlace, push = false) => setUrl({ view: "graph", path: place.path, card: place.card }, push), [setUrl]);
  const showInGraph = useCallback((card: string) => setUrl({ view: "graph", card }, true), [setUrl]);
  const showOnWeb = useCallback((focus: string) => setUrl({ view: "web", focus }, true), [setUrl]);
  /** Report flow ⇄ Source web inside the graph: no scroll jump. */
  const onViewChange = useCallback((v: ExplorerView) => setUrl({ view: v }, true), [setUrl]);
  const r = report.data;
  const context = useMemo(
    () => ({
      claims: r?.claims ?? {},
      sources: r?.sources ?? {},
      activeClaimId: aside?.kind === "citation" ? aside.claimId : null,
      openCitation,
    }),
    [r?.claims, r?.sources, aside, openCitation],
  );

  if (run.isError) {
    if (run.error instanceof ApiError && run.error.status === 404) {
      return <Alert className="mx-auto max-w-3xl">This research doesn&apos;t exist or isn&apos;t yours.</Alert>;
    }
    return <ErrorLine message="Couldn't load this research." onRetry={() => void run.refetch()} />;
  }
  if (run.isPending || (reportId && report.isPending)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (status === "COMPLETED" && !reportId) {
    return <Alert className="mx-auto max-w-3xl">This research finished without a report.</Alert>;
  }
  if (report.isError || !r || !reportId) {
    return <ErrorLine message="Couldn't load the report." onRetry={() => void report.refetch()} />;
  }

  const claims = r.claims ?? {};
  const sources = r.sources ?? {};
  const sections = r.sections ?? [];
  const counts = countLabels(Object.values(claims).map((c) => c.trustLabel));

  return (
    <ReportContext.Provider value={context}>
      <Link href="/dashboard" className={`${buttonVariants({ variant: "ghost", size: "sm" })} -ml-3`}>
        <ArrowLeft aria-hidden /> Dashboard
      </Link>
      <header className="mt-4 border-b border-border pb-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Overline>
            Research report ·{" "}
            {r.createdAt ? new Date(r.createdAt).toLocaleDateString(undefined, { dateStyle: "long" }) : ""}
          </Overline>
        <div className="flex flex-wrap gap-2">
          <a href={exportUrl(reportId, "pdf")} download className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Download aria-hidden /> PDF
          </a>
          <a href={exportUrl(reportId, "md")} download className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <FileText aria-hidden /> Markdown
          </a>
          <Button
            size="sm"
            variant={aside?.kind === "versions" ? "primary" : "secondary"}
            aria-expanded={aside?.kind === "versions"}
            onClick={() => setAside(aside?.kind === "versions" ? null : { kind: "versions" })}
          >
            <History aria-hidden /> Versions
          </Button>
        </div>
        </div>
        <h1 className="mt-4 max-w-4xl font-display text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.08] tracking-tight">
          {r.title}
        </h1>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
          {[
            [Object.keys(sources).length, "sources read"],
            [Object.keys(claims).length, "cited claims"],
            [sections.length, "sections"],
          ].map(([n, label]) => (
            <div key={label} className="flex items-baseline gap-2">
              <dt className="tabular font-display text-heading-lg font-semibold">{n}</dt>
              <dd className="text-body-sm text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
        <EvidenceBar className="mt-6" counts={counts} />
        <p className="mt-2 text-caption text-subtle-foreground">
          Click a citation number to see the exact passage it comes from. Select text to simplify, expand or translate it.
        </p>
      </header>

      <div className="sticky top-16 z-10 -mx-4 mt-6 flex justify-center bg-background/90 px-4 py-3 backdrop-blur md:static md:mx-0 md:justify-start md:bg-transparent md:p-0 md:backdrop-blur-none">
        <ExplorerTabs view={view} onChange={switchView} />
      </div>

      {view !== "read" ? (
        <div className="mt-8">
          <ReportExplorer
            report={r}
            view={view}
            baseHref={pathname}
            cardId={deck.cardId}
            deckKey={deck.key}
            graphPath={view === "graph" ? graphPath : null}
            graphCard={view === "graph" ? params.get("card") : null}
            focusId={params.get("focus")}
            onOpenCard={openCard}
            onCardChange={onCardChange}
            onGraphChange={onGraphChange}
            onFocusChange={onFocusChange}
            onViewChange={onViewChange}
            onOpenClaim={(claimId) => readAt(`[data-claim-id="${CSS.escape(claimId)}"]`, () => openCitation(claimId))}
            onReadSection={(sectionId) => readAt(`#section-${CSS.escape(sectionId)}`)}
            onShowInGraph={showInGraph}
            onShowOnWeb={showOnWeb}
          />
        </div>
      ) : (
      <>
      <div className="mt-6">
        <ExplorerInvite report={r} onStart={() => openCard("overview")} onGraph={() => switchView("graph")} />
      </div>

      <div className="mt-8">
        <ReportVisuals report={r} counts={counts} onOpenClaim={openCitation} />
      </div>

      <div className="mt-12 flex items-center gap-4">
        <span className="font-mono text-micro uppercase text-subtle-foreground">The report</span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>

      <div className={cn("mt-8 xl:grid xl:gap-8", aside ? "xl:grid-cols-[minmax(0,1fr)_22rem]" : "xl:grid-cols-[12rem_minmax(0,1fr)]")}>
        {!aside && (
          <nav aria-label="Sections" className="hidden xl:block">
            <p className="sticky top-20 mb-3 font-mono text-micro uppercase text-subtle-foreground">Contents</p>
            <ol className="sticky top-28 space-y-1 border-l border-border text-body-sm">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#section-${s.id}`} className="-ml-px flex gap-2 border-l border-transparent py-1 pl-3 text-muted-foreground hover:border-primary hover:text-foreground">
                    <span className="tabular font-mono text-caption text-subtle-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <span className="line-clamp-2">{s.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <article className="min-w-0 max-w-3xl space-y-14">
          {sections.map((s) =>
            GENERATED_SECTIONS.has(s.key ?? "") ? (
              <section key={s.id} id={`section-${s.id}`} aria-labelledby={`sec-${s.id}`} className="scroll-mt-20" data-section-key={s.key}>
                <div className="flex items-end justify-between gap-2 border-b border-border pb-2">
                  <h2 id={`sec-${s.id}`} className="font-display text-heading-lg font-semibold">
                    {s.title}
                  </h2>
                  <span className="font-mono text-micro text-subtle-foreground">Built from the sources</span>
                </div>
                <div className={s.key === "references" ? "mt-4 text-body-sm text-muted-foreground" : "mt-4"}>
                  <TipTapView doc={s.contentDoc} />
                </div>
              </section>
            ) : (
              <SectionEditor key={`${s.id}:${epoch}`} reportId={reportId} section={s} />
            ),
          )}
          <p className="border-t border-border pt-4 text-caption text-subtle-foreground">
            Research draft. Check important facts before you submit it anywhere.
          </p>
        </article>

        {aside && (
          <aside
            aria-label={aside.kind === "citation" ? "Citation source" : "Versions"}
            className="fixed inset-0 z-40 overflow-y-auto bg-background p-4 xl:static xl:z-auto xl:p-0"
          >
            <div className="xl:sticky xl:top-4 xl:max-h-screen xl:overflow-y-auto xl:border-l xl:border-border xl:pl-6">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-mono text-micro uppercase text-subtle-foreground">{aside.kind === "citation" ? "Source" : "Versions"}</p>
                <Button size="icon" variant="ghost" aria-label="Close panel" onClick={() => setAside(null)}>
                  <X aria-hidden />
                </Button>
              </div>
              {aside.kind === "citation" ? (
                <CitationPanel
                  key={aside.claimId}
                  reportId={reportId}
                  claimId={aside.claimId}
                  refreshes={refreshes}
                  onRefreshStarted={(claimId, runId, before) => setRefreshes((m) => ({ ...m, [claimId]: { runId, before } }))}
                />
              ) : (
                <VersionsPanel reportId={reportId} onRestored={() => setEpoch((e) => e + 1)} />
              )}
            </div>
          </aside>
        )}
      </div>
      </>
      )}
    </ReportContext.Provider>
  );
}
