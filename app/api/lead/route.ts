import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getResend } from '@/lib/email/send'
import { leadRatelimit } from '@/lib/rate-limit/public-forms'
import { getClientIp } from '@/lib/request-ip'
import { isReachable } from '@/lib/lead'

const leadSchema = z.object({
  business: z.string().trim().min(1).max(120),
  need: z.string().trim().min(1).max(200),
  company: z.string().trim().min(1).max(120),
  town: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120),
  contact: z.string().trim().max(200).refine(isReachable, 'Enter a phone number or email'),
  page: z.string().max(200).optional(),
  source: z.string().max(200).optional(),
  // Honeypot: people never see this field, so anything in it is a bot.
  company_url: z.string().max(200).optional(),
})

export async function POST(request: NextRequest) {
  try {
    const data: unknown = await request.json().catch(() => null)
    const parsed = leadSchema.safeParse(data)
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Please check your answers' }, { status: 400 })
    }

    const { business, need, company, town, name, contact, page, source, company_url } = parsed.data
    if (company_url) return NextResponse.json({ success: true })

    // If the limiter itself is down, still deliver: losing a lead costs more than a few spam emails.
    const limit = await leadRatelimit.limit(getClientIp(request)).catch((error: unknown) => {
      console.error('[Lead] Rate limiter unavailable:', error)
      return { success: true }
    })
    if (!limit.success) {
      return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 })
    }

    // Plain text only, so nothing a visitor types is ever rendered as HTML.
    const { error } = await getResend().emails.send({
      from: `${process.env.FROM_NAME || 'Kenstera'} <${process.env.FROM_EMAIL || 'notifications@kenstera.com'}>`,
      to: 'contact@kenstera.com',
      ...(contact.includes('@') ? { replyTo: contact } : {}),
      subject: `New lead: ${name} (${company}, ${town})`.replace(/[\r\n]+/g, ' '),
      text: [
        `Name: ${name}`,
        `Reach them at: ${contact}`,
        `Business: ${company}`,
        `Trade: ${business}`,
        `Town: ${town}`,
        `Problem: ${need}`,
        `Sent from: ${page || 'unknown'}`,
        `Came from: ${source || 'unknown'}`,
      ].join('\n'),
    })

    if (error) {
      console.error('[Lead] Resend error:', error)
      return NextResponse.json({ success: false, error: 'Could not send' }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[Lead] Unexpected error:', error)
    return NextResponse.json({ success: false, error: 'Something went wrong' }, { status: 500 })
  }
}
