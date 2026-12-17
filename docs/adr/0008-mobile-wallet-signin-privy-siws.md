# ADR 0008 - Mobile wallet sign-in through Privy SIWS

Status: Accepted
Date: 2026-12-15

## Context

The Rust Worker authenticates every user-scoped route with a Privy ES256
bearer (`apps/api/src/v1/auth.rs`), and `apps/web` obtains one from
`@privy-io/react-auth` with email or wallet login. `apps/mobile` has no Privy
dependency: it calls only the public `POST /v1/scan`, while Radar, the token
dossier, watch rules and predictions all need an authenticated subject. The
Long Tail track judges the installed APK by running its wallet connect and
sign flow itself, so an email signup or a hand-copied token breaks the entry.

## Decision

Pasar Scan signs in with the user's Solana wallet through Privy's Expo SDK. The
app connects over Mobile Wallet Adapter (the existing
`@wallet-ui/react-native-kit` provider), asks Privy for a SIWS message
(`useLoginWithSiws().generateMessage({ wallet, from })`), signs it with the
wallet's `signMessages`, and exchanges the base58 signature for a Privy session
(`login({ signature, message, wallet: { walletClientType, connectorType } })`).
Every API request sends `getAccessToken()` as its bearer, and the Worker
verifies it with the app id and JWKS it already trusts. The SDK persists the
session in secure storage.

The Privy subject (`did:privy:...`) remains the tenant key. The wallet address
is a linked account, never a second identity, so a web user who later signs in
with the same wallet keeps one set of rows.

## Alternatives

- **An API-side SIWS session.** Verify the ed25519 signature in the Worker and
  mint either a Pasar-signed session or a Privy token over its REST API. It
  removes the Privy Expo client id and its native peers, but adds a second auth
  mechanism, a new secret, and, for our own tokens, a key-rotation and refresh
  policy.
- **Email or SMS OTP through Privy.** Same token path as web, but a judge must
  create an account before Radar opens, and the flow ignores the wallet the
  track requires.
- **Stay unauthenticated.** Keeps `POST /v1/scan` and the three demo mints;
  Radar, the dossier, watchlist, rules and predictions stay unreachable.

## Consequences

- No API, schema, or secret change: the existing Privy verification is the only
  auth path, and a rollback is a branch revert.
- The app needs a Privy app client id (`EXPO_PUBLIC_PRIVY_CLIENT_ID`) with
  wallet login enabled, plus `@privy-io/expo` and its native peers, so the APK
  is rebuilt.
- The dashboard registers `com.thepasar.scanner` as an allowed app identifier
  and `thepasar` as an allowed app URL scheme, so `app.json` exposes both
  `thepasar` and the existing `pasarsan` scheme.
- Sign-in needs a wallet that can sign messages; Phantom and the Fake Wallet
  both do. A device without one can still scan, but Radar and the dossier show
  a sign-in gate.
- If Privy is unreachable the app cannot establish a session; public scanning
  keeps working.
- The Expo SDK's SIWS hook is the contract: a Privy SDK upgrade can change
  `generateMessage`/`login`, and the device flow must be re-run after it.
