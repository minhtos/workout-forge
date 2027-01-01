import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

const auth = vi.hoisted(() => ({
  getSession: () => Promise.resolve({ data: { session: null } }),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
  signInWithPassword: vi.fn(() => Promise.resolve({ error: null })),
  signUp: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
  resetPasswordForEmail: vi.fn(() => Promise.resolve({ error: null })),
}))
vi.mock('./lib/supabase', () => ({ supabase: { auth }, requireSupabase: () => ({ auth }) }))

let solve: (token: string) => void

beforeEach(() => {
  window.localStorage.clear()
  vi.clearAllMocks()
  let tokens = 0
  window.turnstile = {
    render: (_, options) => { solve = options.callback; act(() => options.callback(`token-${++tokens}`)); return 'widget' },
    remove: () => undefined,
  }
})
afterEach(() => { cleanup(); vi.unstubAllEnvs(); delete window.turnstile })

const redirect = `${window.location.origin}/`
const fill = (password = true) => {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'me@example.com' } })
  if (password) fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } })
}
const submit = async () => { await act(async () => { fireEvent.submit(screen.getByLabelText('Email').closest('form')!) }) }

async function runAllFlows() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await act(async () => {})
  fill()
  await submit()
  fireEvent.click(screen.getByRole('tab', { name: 'Create account' }))
  fill()
  await submit()
  fireEvent.click(screen.getByRole('tab', { name: 'Sign in' }))
  fireEvent.click(screen.getByRole('button', { name: /forgot your password/i }))
  fill(false)
  await submit()
  await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalled())
}

describe('Supabase auth calls and CAPTCHA', () => {
  it('send a fresh captchaToken with each call when a site key is set', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key')
    await runAllFlows()
    expect(solve).toBeTypeOf('function')
    expect(auth.signInWithPassword.mock.calls).toEqual([[{ email: 'me@example.com', password: 'secret123', options: { captchaToken: 'token-1' } }]])
    expect(auth.signUp.mock.calls).toEqual([[{ email: 'me@example.com', password: 'secret123', options: { emailRedirectTo: redirect, captchaToken: 'token-2' } }]])
    expect(auth.resetPasswordForEmail.mock.calls).toEqual([['me@example.com', { redirectTo: redirect, captchaToken: 'token-3' }]])
  })

  it('are exactly as before when no site key is set', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '')
    await runAllFlows()
    expect(auth.signInWithPassword.mock.calls).toStrictEqual([[{ email: 'me@example.com', password: 'secret123' }]])
    expect(auth.signUp.mock.calls).toStrictEqual([[{ email: 'me@example.com', password: 'secret123', options: { emailRedirectTo: redirect } }]])
    expect(auth.resetPasswordForEmail.mock.calls).toStrictEqual([['me@example.com', { redirectTo: redirect }]])
    expect(document.querySelector('.auth-captcha')).toBeNull()
  })
})
