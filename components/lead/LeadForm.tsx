"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { ChevronRight } from "lucide-react";
import { BlockSection, TITLE_CLASS, TitleBlock } from "@/components/exact";
import { Button } from "@/components/el/ui";
import { isReachable } from "@/lib/lead";
import { getSource, track } from "@/lib/track";

type Step = "business" | "need" | "company" | "contact";
type Field = "business" | "need" | "company" | "town" | "name" | "contact";
type Answers = Partial<Record<Field, string>>;

// Easy taps first, anything personal last.
const CHOICES = {
  business: {
    title: "What kind of work do you do?",
    options: ["Plumbing", "Heating & cooling", "Electrical", "Roofing", "Landscaping", "Cleaning"],
    otherLabel: "Your trade",
  },
  need: {
    title: "What's costing you jobs right now?",
    options: [
      "Not enough people are calling",
      "We miss calls while we're working",
      "Competitors have more Google reviews",
      "Our website looks outdated",
    ],
    otherLabel: "What's going on?",
  },
} as const;

const MISSING: Record<Field, string> = {
  business: "Enter your trade.",
  need: "Tell us what's going on.",
  company: "Enter your business name.",
  town: "Enter your town.",
  name: "Enter your name.",
  contact: "Enter your phone number.",
};

const STEPS: Step[] = ["business", "need", "company", "contact"];

const choiceClass =
  "flex min-h-13 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-[16px] leading-[1.3] text-black shadow-[0_0_0_1px_rgba(0,0,0,0.14)] transition-colors hover:bg-surface aria-pressed:bg-surface aria-pressed:shadow-[0_0_0_2px_#000]";

const primaryClass = "h-13 w-full rounded-xl bg-black text-[16px] text-white transition-opacity hover:opacity-90";

function TextField({
  label,
  error,
  ...props
}: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] text-black">
        {label}
        <span aria-hidden="true" className="text-[#b42318]">
          {" *"}
        </span>
      </label>
      <input
        id={id}
        required
        maxLength={120}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-13 w-full rounded-xl bg-surface px-4 text-[16px] text-black outline-none focus-visible:ring-2 focus-visible:ring-black/60 aria-invalid:ring-2 aria-invalid:ring-[#b42318]"
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[14px] text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A lead form that asks one thing per step. The card has a fixed height, so the page never moves
 * between steps. `business` skips the first step on pages written for one trade.
 */
function Steps({ business }: { business?: string }) {
  const steps = business ? STEPS.slice(1) : STEPS;
  const [answers, setAnswers] = useState<Answers>(business ? { business } : {});
  const [index, setIndex] = useState(0);
  const [other, setOther] = useState(false);
  const [byEmail, setByEmail] = useState(false);
  const [picked, setPicked] = useState("");
  const [errors, setErrors] = useState<Answers>({});
  const [status, setStatus] = useState<"asking" | "sending" | "sent" | "failed">("asking");
  const root = useRef<HTMLDivElement>(null);
  const trap = useRef<HTMLInputElement>(null);

  const step = steps[index];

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

  async function send(all: Answers) {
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

  /** Records the step and moves on. Only tapped options are reported, never typed text. */
  function advance(values: Answers, choice: string) {
    const all = { ...answers, ...values };
    track(`lead_step_${step}`, { number: index + 1, choice, page: window.location.pathname });
    setAnswers(all);
    setOther(false);
    setPicked("");
    setErrors({});
    setIndex(index + 1);
    if (index + 1 === steps.length) void send(all);
  }

  function pick(key: "business" | "need", option: string) {
    if (picked) return;
    setPicked(option);
    // A beat to show what was tapped before the next step replaces it.
    window.setTimeout(() => advance({ [key]: option }, option), 180);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values: Answers = {};
    const wrong: Answers = {};
    for (const [key, value] of new FormData(form)) {
      const field = key as Field;
      const text = String(value).trim();
      values[field] = text;
      if (!text) wrong[field] = field === "contact" && byEmail ? "Enter your email." : MISSING[field];
      else if (field === "contact" && !isReachable(text))
        wrong[field] = byEmail ? "That email doesn't look complete." : "Enter all 10 digits of your number.";
    }
    setErrors(wrong);
    const first = Object.keys(wrong)[0];
    if (first) {
      form.querySelector<HTMLInputElement>(`input[name="${first}"]`)?.focus();
      track("lead_form_error", { step: step ?? "end", field: first });
      return;
    }
    advance(values, "typed");
  }

  /** Clears a field's message as soon as the visitor starts fixing it. */
  function clearError(event: FormEvent<HTMLFormElement>) {
    const { name } = event.target as HTMLInputElement;
    if (errors[name as Field]) setErrors({ ...errors, [name]: undefined });
  }

  function back() {
    track("lead_form_back", { step: step ?? "end" });
    setOther(false);
    setErrors({});
    setIndex(index - 1);
  }

  const mailto = `mailto:contact@kenstera.com?subject=${encodeURIComponent("Quote request")}&body=${encodeURIComponent(
    Object.entries(answers)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n"),
  )}`;

  const number = Math.min(index + 1, steps.length);
  const choice = step === "business" || step === "need" ? CHOICES[step] : null;
  const title = choice ? choice.title : step === "company" ? "What's your business called?" : "Where can we reach you?";

  return (
    <div
      ref={root}
      className="ring-hairline mx-auto flex h-[580px] w-full max-w-[480px] flex-col rounded-2xl bg-white p-5 text-left sm:p-8"
    >
      <div className="flex h-5 items-center justify-between text-[13px] text-subtle">
        <span>
          Step {number} of {steps.length}
        </span>
        {step && index > 0 && (
          <button type="button" onClick={back} className="underline underline-offset-4 hover:text-black">
            Back
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-1.5" aria-hidden="true">
        {steps.map((s, i) => (
          <span key={s} className={`h-1 flex-1 rounded-full ${i < number ? "bg-black" : "bg-black/10"}`} />
        ))}
      </div>

      {step ? (
        <div key={step} className="pop-in mt-6 flex flex-1 flex-col">
          <h3 className="text-[22px] leading-[1.3] tracking-[-0.2px] text-black">{title}</h3>
          {step === "contact" && (
            <p className="mt-2 text-[15px] leading-[1.5] text-subtle">
              {`We’ll look up ${answers.company} and tell you what we’d fix first.`}
            </p>
          )}

          {choice && !other ? (
            <div className="mt-5 space-y-2">
              {choice.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => pick(step as "business" | "need", option)}
                  aria-pressed={(picked || answers[step as Field]) === option}
                  className={choiceClass}
                >
                  {option}
                  <ChevronRight className="h-4 w-4 flex-none text-black/40" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOther(true)}
                className="w-full py-2 text-[14px] text-subtle underline underline-offset-4 hover:text-black"
              >
                Something else
              </button>
            </div>
          ) : (
            <form onSubmit={submit} onChange={clearError} noValidate className="mt-5 space-y-4">
              {choice && <TextField name={step} error={errors[step as Field]} label={choice.otherLabel} autoFocus enterKeyHint="next" />}
              {step === "company" && (
                <>
                  <TextField
                    name="company"
                    error={errors.company}
                    label="Business name"
                    defaultValue={answers.company}
                    autoComplete="organization"
                    enterKeyHint="next"
                  />
                  <TextField
                    name="town"
                    error={errors.town}
                    label="Town"
                    defaultValue={answers.town}
                    autoComplete="address-level2"
                    enterKeyHint="next"
                  />
                </>
              )}
              {step === "contact" && (
                <>
                  <TextField
                    name="name"
                    error={errors.name}
                    label="Your name"
                    defaultValue={answers.name}
                    autoComplete="name"
                    enterKeyHint="next"
                  />
                  {/* type and inputMode pick the phone keyboard: a number pad, or the email layout. */}
                  <TextField
                    key={byEmail ? "email" : "tel"}
                    name="contact"
                    error={errors.contact}
                    label={byEmail ? "Email" : "Phone number"}
                    type={byEmail ? "email" : "tel"}
                    inputMode={byEmail ? "email" : "tel"}
                    autoComplete={byEmail ? "email" : "tel"}
                    enterKeyHint="send"
                  />
                </>
              )}
              <button type="submit" className={primaryClass}>
                {step === "contact" ? "Send" : "Continue"}
              </button>
              {step === "contact" && (
                <button
                  type="button"
                  onClick={() => {
                    setByEmail(!byEmail);
                    setErrors({});
                  }}
                  className="w-full text-[14px] text-subtle underline underline-offset-4 hover:text-black"
                >
                  {byEmail ? "Use my phone number instead" : "Use email instead"}
                </button>
              )}
            </form>
          )}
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
      {/* Honeypot, hidden from people. */}
      <input ref={trap} name="company_url" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
    </div>
  );
}

/** The form as a page section with its heading. */
export function LeadForm({ business, id = "start" }: { business?: string; id?: string }) {
  return (
    <BlockSection id={id} className="px-4 pb-20 pt-20 lg:px-8 lg:pb-[120px] lg:pt-[120px]">
      <TitleBlock eyebrow="Get started">
        <h2 className={TITLE_CLASS}>Find out what&rsquo;s costing you jobs</h2>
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
