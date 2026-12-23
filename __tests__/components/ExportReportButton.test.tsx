import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ExportReportButton } from '@/components/trends/ExportReportButton'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  URL.createObjectURL = vi.fn(() => 'blob:report')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

async function openDialog() {
  render(<ExportReportButton />)
  await userEvent.click(screen.getByRole('button', { name: 'Export report' }))
}

it('downloads the chosen version', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  fetchMock.mockResolvedValue(new Response('pdf', { headers: { 'Content-Type': 'application/pdf' } }))
  await openDialog()
  await userEvent.click(screen.getByRole('radio', { name: /Public-safe/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
  await waitFor(() => expect(screen.getByText('Report downloaded.')).toBeInTheDocument())
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ edition: 'public', from: null, to: null })
  expect(click).toHaveBeenCalledOnce()
})

it('shows the reason when the export fails', async () => {
  fetchMock.mockResolvedValue(Response.json({ error: 'There are no analyzed consultations in this period' }, { status: 404 }))
  await openDialog()
  await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
  expect(await screen.findByText('There are no analyzed consultations in this period')).toBeInTheDocument()
})
