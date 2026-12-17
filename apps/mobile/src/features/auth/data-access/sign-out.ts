/**
 * Ends the Privy session and drops cached API data (the previous user's Radar
 * and dossier must not linger). The cache is cleared even if logout fails.
 */
export async function signOut(logout: () => Promise<void>, clearCache: () => void): Promise<void> {
  try {
    await logout()
  } finally {
    clearCache()
  }
}
