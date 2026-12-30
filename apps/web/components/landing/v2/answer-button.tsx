"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type MouseEvent } from "react";

import { cn } from "@/lib/utils";

import { IconArrow, IconCheck } from "./icons";

type State = "idle" | "loading" | "success" | "error";

/** How long a navigation may take before the button says it failed and offers a retry. */
const TIMEOUT_MS = 8000;

/**
 * The landing's main call to action. States (all inside the button, announced politely to screen readers):
 * - idle: label + arrow. Hover/focus: background darkens, label swaps to `reply`, arrow moves 2px (150 ms).
 * - pressed: scales to 0.97 at once, returns softly (shared `.mi` rule in globals.css).
 * - loading: after the click, while the next page loads — spinner + "Opening…", aria-busy.
 * - success: the page is ready — check + "Opening…" until it swaps in.
 * - error: nothing happened within 8 s — "Couldn't open. Try again", a click retries.
 * It stays a real link: without JavaScript, or with Ctrl/Cmd/middle-click, the browser navigates normally.
 */
export function AnswerButton({
  href,
  idle,
  reply,
  className,
}: {
  href: string;
  idle: string;
  reply: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<Exclude<State, "success">>("idle");
  const [hover, setHover] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pendingRef = useRef(false);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  // The click set "loading" and started the transition in one batch, so loading + not pending = page ready.
  const shown: State = state === "loading" && !pending ? "success" : state;
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (shown === "loading" || shown === "success") return;
    setState("loading");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (pendingRef.current) setState("error");
    }, TIMEOUT_MS);
    startTransition(() => router.push(href));
  };

  const label =
    shown === "loading" || shown === "success" ? "Opening…" : shown === "error" ? "Couldn't open. Try again" : hover ? reply : idle;

  return (
    <Link
      href={href}
      onClick={onClick}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      aria-busy={shown === "loading"}
      className={cn(
        "mi group relative inline-flex h-14 items-center gap-3 rounded-full pl-7 pr-2 fs-body font-semibold shadow-float",
        shown === "error"
          ? "bg-danger-soft text-danger hover:bg-danger-soft"
          : "bg-primary text-primary-foreground hover:bg-primary-hover",
        className,
      )}
    >
      <span aria-live="polite" className="whitespace-nowrap">
        {label}
      </span>
      <span
        aria-hidden
        className={cn(
          "grid size-10 place-items-center rounded-full",
          shown === "error" ? "bg-danger text-danger-soft" : "bg-primary-foreground text-primary",
        )}
      >
        {shown === "loading" ? (
          <svg viewBox="0 0 20 20" className="size-5 motion-safe:animate-spin" fill="none" stroke="currentColor" strokeWidth={1.6}>
            <path d="M10 3a7 7 0 1 1-7 7" strokeLinecap="round" />
          </svg>
        ) : shown === "success" ? (
          <IconCheck className="size-5" />
        ) : (
          <IconArrow className="mi-arrow size-5" />
        )}
      </span>
    </Link>
  );
}
