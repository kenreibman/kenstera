import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Free Intake Leak Audit',
  description: 'Stop wasting money on shared leads that never convert. Get a free intake leak audit for your personal injury firm and see where cases slip away.',
}

export default function PIIntakeAuditLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
