"use client";

import Script from "next/script";
import { useEffect } from "react";
import { rememberSource, track } from "@/lib/track";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

/**
 * Site-wide tracking. Records where the visit came from, and every click toward a contact:
 * contact page, booking link, email or phone, with the page and button it came from.
 */
export function Tracking() {
  useEffect(() => {
    rememberSource();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a");
      const href = link?.getAttribute("href");
      if (!link || !href) return;
      const kind = href.startsWith("/contact")
        ? "contact_page"
        : href.includes("cal.com")
          ? "booking_link"
          : href.startsWith("mailto:")
            ? "email"
            : href.startsWith("tel:")
              ? "phone"
              : null;
      if (!kind) return;
      track("contact_click", {
        kind,
        page: window.location.pathname,
        button: (link.textContent ?? "").trim().slice(0, 60),
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!GA_ID) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
gtag('config', '${GA_ID}');`}
      </Script>
    </>
  );
}
