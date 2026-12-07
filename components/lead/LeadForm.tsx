"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BlockSection, TITLE_CLASS, TitleBlock } from "@/components/exact";
import { Button } from "@/components/el/ui";
import { isReachable } from "@/lib/lead";
import { getSource, track } from "@/lib/track";

type Key = "business" | "need" | "town" | "name" | "contact";

interface Question {
  key: Key;
  ask: (answers: Partial<Record<Key, string>>) => string;
  placeholder: string;
  options?: string[];
  autoComplete?: string;
}

const QUESTIONS: Question[] = [
  {
    key: "business",
    ask: () => "What kind of business do you run?",
    placeholder: "Something else? Type it here",
    options: ["Plumbing", "HVAC", "Electrical", "Roofing", "Landscaping", "Cleaning"],
  },
  {
    key: "need",
    ask: () => "What would help you most right now?",
    placeholder: "Or tell us in your own words",
    options: ["More Google reviews", "Stop losing missed calls", "A better website", "Not sure yet"],
  },
  { key: "town", ask: () => "What town are you in?", placeholder: "Your town", autoComplete: "address-level2" },
  { key: "name", ask: () => "What's your name?", placeholder: "Your name", autoComplete: "name" },
  {
    key: "contact",
    ask: (a) => `Thanks, ${a.name?.split(" ")[0]}. What's the best phone number or email?`,
    placeholder: "Phone or email",
  },
];

/**
 * A lead form that shows one question at a time with a step count. The card has a fixed height, so
 * the page never moves between steps. `business` skips the first question on pages written for one
 * trade.
 */
function Steps({ business }: { business?: string }) {
  const questions = business ? QUESTIONS.slice(1) : QUESTIONS;
  const [answers, setAnswers] = useState<Partial<Record<Key, string>>>(business ? { business } : {});
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");
  const [status, setStatus] = useState<"asking" | "sending" | "sent" | "failed">("asking");
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trap = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const question = questions[index];

  // Counted once, when the form is actually on screen: the top of the drop-off funnel.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        track("lead_form_view", { page: window.location.pathname });
        seen.disconnect();
      },
      { threshold: 0.5 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    // Only take focus once the visitor has started, so loading the page never jumps to the form.
    // Steps with buttons are left alone, so a phone keyboard doesn't cover them.
    if (started.current && !questions[index]?.options) input.current?.focus({ preventScroll: true });
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(all: Partial<Record<Key, string>>) {
    setStatus("sending");
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...all,
          page: window.location.pathname,
          source: getSource(),
          company_url: trap.current?.value,
        }),
      });
      setStatus(res.ok ? "sent" : "failed");
      track(res.ok ? "lead_form_sent" : "lead_form_failed", { page: window.location.pathname });
      if (res.ok) {
        // The standard conversion events, so ad platforms and GA4 recognise the lead.
        window.gtag?.("event", "generate_lead");
        window.fbq?.("track", "Lead");
      }
    } catch {
      setStatus("failed");
      track("lead_form_failed", { page: window.location.pathname });
    }
  }

  function answer(value: string) {
    const text = value.trim();
    if (!text || !question) return;
    if (question.key === "contact" && !isReachable(text)) {
      setHint("That doesn't look like a phone number or email.");
      track("lead_form_error", { step: question.key });
      return;
    }
    // One event per question answered. Only tapped options are reported, never typed text.
    const choice = question.options ? (question.options.includes(text) ? text : "typed") : "answered";
    track(`lead_step_${question.key}`, { number: index + 1, choice, page: window.location.pathname });
    started.current = true;
    const all = { ...answers, [question.key]: text };
    setAnswers(all);
    const next = questions[index + 1];
    setDraft(next && !next.options ? (all[next.key] ?? "") : "");
    setHint("");
    setIndex(index + 1);
    if (!next) void send(all);
  }

  function back() {
    if (index === 0) return;
    const previous = questions[index - 1];
    track("lead_form_back", { step: question?.key ?? "end" });
    setDraft(previous.options ? "" : (answers[previous.key] ?? ""));
    setHint("");
    setIndex(index - 1);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    answer(draft);
  }

  const mailto = `mailto:contact@kenstera.com?subject=${encodeURIComponent("Quote request")}&body=${encodeURIComponent(
    Object.entries(answers)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n"),
  )}`;

  const step = Math.min(index + 1, questions.length);
  const last = index === questions.length - 1;

  return (
    <div
      ref={root}
      className="ring-hairline mx-auto flex h-[500px] w-full max-w-[560px] flex-col rounded-2xl bg-white p-5 text-left sm:p-8"
    >
      <div className="flex items-center justify-between text-[13px] text-subtle">
        <span>
          Step {step} of {questions.length}
        </span>
        {question && index > 0 && (
          <button type="button" onClick={back} className="underline underline-offset-4 hover:text-black">
            Back
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-1.5" aria-hidden="true">
        {questions.map((q, i) => (
          <span key={q.key} className={`h-1 flex-1 rounded-full ${i < step ? "bg-black" : "bg-black/10"}`} />
        ))}
      </div>

      {question ? (
        <div key={question.key} className="pop-in mt-7 flex flex-1 flex-col">
          <label htmlFor="lead-answer" className="text-[22px] leading-[1.3] tracking-[-0.2px] text-black">
            {question.ask(answers)}
          </label>

          {question.options && (
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {question.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => answer(option)}
                  aria-pressed={answers[question.key] === option}
                  className="min-h-13 rounded-xl px-3 py-2 text-[15px] leading-[1.3] text-black shadow-[0_0_0_1px_rgba(0,0,0,0.14)] transition-colors hover:bg-surface aria-pressed:bg-surface aria-pressed:shadow-[0_0_0_1.5px_#000]"
                >
                  {option}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className={question.options ? "mt-auto flex gap-2" : "mt-6 flex flex-col gap-3"}>
            <input
              id="lead-answer"
              ref={input}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={question.placeholder}
              autoComplete={question.autoComplete ?? "off"}
              maxLength={120}
              // flex-1 only in the side-by-side layout: stacked, it would collapse the box's height.
              className={`h-12 w-full min-w-0 rounded-xl bg-surface px-4 text-[16px] text-black outline-none focus-visible:ring-2 focus-visible:ring-black/60 ${question.options ? "flex-1" : "flex-none"}`}
            />
            {/* Honeypot, hidden from people. */}
            <input ref={trap} name="company_url" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            {/* On button steps, Next only appears once something is typed. */}
            {(!question.options || draft.trim()) && (
              <button
                type="submit"
                className="h-12 flex-none rounded-xl bg-black px-6 text-[15px] text-white disabled:opacity-30"
                disabled={!draft.trim()}
              >
                {last ? "Send" : "Next"}
              </button>
            )}
          </form>
          <p role="status" className="mt-2 min-h-5 text-[13px] text-subtle">
            {hint}
          </p>
        </div>
      ) : (
        <div role="status" className="pop-in flex flex-1 flex-col items-center justify-center gap-5 text-center">
          {status === "sending" && <p className="text-[15px] text-subtle">Sending…</p>}
          {status === "sent" && (
            <>
              <p className="text-[22px] leading-[1.3] text-black">
                Got it. We&rsquo;ll be in touch.
                <br />
                Want to pick a time for a call now?
              </p>
              <Button href="/contact">Pick a time</Button>
            </>
          )}
          {status === "failed" && (
            <p className="text-[18px] leading-[1.4] text-black">
              That didn&rsquo;t send.{" "}
              <a href={mailto} className="underline underline-offset-4">
                Email us your answers
              </a>{" "}
              instead.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** The form as a page section with its heading. */
export function LeadForm({ business, id = "start" }: { business?: string; id?: string }) {
  return (
    <BlockSection id={id} className="px-6 pb-20 pt-20 lg:px-8 lg:pb-[120px] lg:pt-[120px]">
      <TitleBlock eyebrow="Get started">
        <h2 className={TITLE_CLASS}>Tell us about your business</h2>
      </TitleBlock>
      <div className="mt-10">
        <Steps business={business} />
      </div>
      <p className="mt-5 text-center text-[14px] text-subtle">
        Prefer email?{" "}
        <a href="mailto:contact@kenstera.com" className="text-black underline underline-offset-4">
          contact@kenstera.com
        </a>
      </p>
    </BlockSection>
  );
}

export default LeadForm;
