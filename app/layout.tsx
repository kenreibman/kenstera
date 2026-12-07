import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { LayoutWrapper } from "@/components/LayoutWrapper";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next"
import { OG_IMAGE, OG_IMAGE_URL } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { Tracking } from "@/components/analytics/Tracking";
import { organizationSchema, websiteSchema } from "@/lib/schema";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fdfcfc",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://kenstera.com"),
  title: {
    default: "Kenstera",
    template: "%s | Kenstera",
  },
  description: "Kenstera accelerates your businesses with automated marketing, lead generation, customer support, and more.",
  // Relative canonical: resolves against metadataBase + the current route's
  // pathname, so every page canonicalizes to itself unless it overrides this.
  alternates: {
    canonical: "./",
  },
  openGraph: {
    title: "Kenstera",
    description:
      "Kenstera accelerates your businesses with automated marketing, lead generation, customer support, and more.",
    url: "https://kenstera.com",
    siteName: "Kenstera",
    locale: "en_US",
    type: "website",
    images: [...OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kenstera",
    description:
      "Kenstera accelerates your businesses with automated marketing, lead generation, customer support, and more.",
    images: [OG_IMAGE_URL],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://stream.mux.com" />
      </head>
      <body
        className={`${inter.variable} font-sans antialiased`}
      >
        <JsonLd data={[organizationSchema(), websiteSchema()]} />
        <LayoutWrapper>
          {children}
        </LayoutWrapper>
        <Analytics />
        <SpeedInsights/>
        <Tracking />
        <Script
          id="meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              !function(f,b,e,v,n,t,s)
              {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window, document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init', '1431516435037638');
            `,
          }}
        />
      </body>
    </html>
  );
}
