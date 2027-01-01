import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthForm } from './AuthForm'

type Options = Record<string, unknown> & { callback: (token: string) => void; 'expired-callback': () => void; 'error-callback': () => void }

let widgets: Options[] = []
const api = {
  render: vi.fn((_: HTMLElement, options: Options) => { widgets.push(options); return `widget-${widgets.length}` }),
  remove: vi.fn(),
}
const solve = (token: string) => act(() => widgets.at(-1)!.callback(token))
const script = () => document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]')

beforeEach(() => { widgets = []; api.render.mockClear(); api.remove.mockClear() })
afterEach(() => { cleanup(); vi.unstubAllEnvs(); delete window.turnstile; script()?.remove() })

const setup = (siteKey = 'site-key') => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', siteKey)
  const onSignIn = vi.fn().mockResolvedValue({ ok: false, message: 'Email or password is incorrect.' })
  const onSignUp = vi.fn().mockResolvedValue({ ok: true, message: 'Check your email.' })
  const onReset = vi.fn().mockResolvedValue({ ok: true, message: 'A link is on its way.' })
  const view = render(<AuthForm idPrefix="t" onSignIn={onSignIn} onSignUp={onSignUp} onReset={onReset} />)
  return { ...view, onSignIn, onSignUp, onReset }
}
const fill = () => {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } })
  const password = screen.queryByLabelText('Password')
  if (password) fireEvent.change(password, { target: { value: 'secret123' } })
}
const submit = () => fireEvent.submit(screen.getByLabelText('Email').closest('form')!)

describe('AuthForm without a Turnstile site key', () => {
  it('renders no widget, loads no script and passes no token', async () => {
    window.turnstile = api
    const { container, onSignIn } = setup('')
    fill()
    submit()
    await screen.findByRole('alert')
    expect(onSignIn.mock.calls[0]).toEqual(['me@example.com', 'secret123'])
    expect(container.querySelector('.auth-captcha')).toBeNull()
    expect(api.render).not.toHaveBeenCalled()
    delete window.turnstile
    cleanup()
    setup('')
    expect(script()).toBeNull()
  })
})

describe('AuthForm with a Turnstile site key', () => {
  beforeEach(() => { window.turnstile = api })

  it('passes the token on sign-in, and gets a fresh widget after a failed attempt', async () => {
    const { onSignIn } = setup()
    await waitFor(() => expect(widgets).toHaveLength(1))
    expect(widgets[0].sitekey).toBe('site-key')
    solve('token-1')
    fill()
    submit()
    await waitFor(() => expect(widgets).toHaveLength(2))
    expect(onSignIn).toHaveBeenCalledWith('me@example.com', 'secret123', 'token-1')
    expect(api.remove).toHaveBeenCalledWith('widget-1')
    // The spent token is never sent twice.
    submit()
    expect((await screen.findByRole('alert')).textContent).toMatch(/security check/i)
    expect(onSignIn).toHaveBeenCalledTimes(1)
  })

  it('passes the token on sign-up', async () => {
    const { onSignUp } = setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Create account' }))
    await waitFor(() => expect(widgets).toHaveLength(1))
    solve('token-up')
    fill()
    submit()
    await screen.findByRole('status')
    expect(onSignUp).toHaveBeenCalledWith('me@example.com', 'secret123', 'token-up')
  })

  it('passes the token on password reset', async () => {
    const { onReset } = setup()
    fireEvent.click(screen.getByRole('button', { name: /forgot your password/i }))
    await waitFor(() => expect(widgets).toHaveLength(1))
    solve('token-reset')
    fill()
    submit()
    await screen.findByRole('status')
    expect(onReset).toHaveBeenCalledWith('me@example.com', 'token-reset')
  })

  it('drops an expired token', async () => {
    const { onSignIn } = setup()
    await waitFor(() => expect(widgets).toHaveLength(1))
    solve('token-1')
    act(() => widgets[0]['expired-callback']())
    fill()
    submit()
    expect((await screen.findByRole('alert')).textContent).toMatch(/security check/i)
    expect(onSignIn).not.toHaveBeenCalled()
    // The request to complete the check goes away once it is complete.
    solve('token-2')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reports a widget error as a failed check, and the button retries', async () => {
    const { onSignIn } = setup()
    await waitFor(() => expect(widgets).toHaveLength(1))
    act(() => widgets[0]['error-callback']())
    expect(screen.getByRole('alert').textContent).toMatch(/could not load/i)
    fill()
    submit()
    await waitFor(() => expect(widgets).toHaveLength(2))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onSignIn).not.toHaveBeenCalled()
  })

  it('loads the Cloudflare script once needed, and retries after it fails', async () => {
    delete window.turnstile
    setup()
    const first = script()!
    expect(first.src).toBe('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit')
    await act(async () => { first.onerror!(new Event('error')) })
    expect(screen.getByRole('alert').textContent).toMatch(/could not load/i)
    expect(script()).toBeNull()
    fill()
    submit()
    const second = script()!
    expect(second).not.toBe(first)
    window.turnstile = api
    await act(async () => { second.onload!(new Event('load')) })
    expect(widgets).toHaveLength(1)
  })
})
