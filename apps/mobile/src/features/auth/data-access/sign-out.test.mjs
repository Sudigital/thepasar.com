import { expect, test } from 'bun:test'

import { signOut } from './sign-out.ts'

test('signOut ends the Privy session and clears cached api data', async () => {
  const calls = []
  await signOut(
    async () => calls.push('logout'),
    () => calls.push('clear'),
  )
  expect(calls).toEqual(['logout', 'clear'])
})

test('signOut clears cached api data even when logout rejects', async () => {
  const calls = []
  await expect(
    signOut(
      async () => {
        calls.push('logout')
        throw new Error('offline')
      },
      () => calls.push('clear'),
    ),
  ).rejects.toThrow('offline')
  expect(calls).toEqual(['logout', 'clear'])
})
