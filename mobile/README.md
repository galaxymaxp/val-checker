# VAL Checker for iPhone

A small Expo app that shows the VAL Checker skin catalog and lets you set
which skins you want. The website stays the real thing: it connects Riot
accounts, keeps the encrypted Riot sessions, checks each store once a day and
sends the emails. This app never sees Riot session material.

## What it does

- **Store:** the selected Riot account's daily offers, the bundles on sale and
  the Night Market while one is running. The app opens here.
- **Watchlist:** the skins the selected Riot account watches, grouped by
  weapon in Collection's order, each card showing the watched skin itself.
- **Collection:** every weapon in the in-game order, then that weapon's skins.
- **Skin:** large art, tier, chroma variants and a Watch button.
- **Search:** the iOS search tab, by skin name.
- **Account:** which Riot account the watchlist is for, its status, and links
  to the website.

Touch and hold any skin for a preview with Watch or Stop watching. With
VoiceOver, swipe up or down on a skin for the same Watch action.

Cards press down on a spring, Store cards rise in when the store loads, the
watched star pops in, and the Store shows placeholder cards while it loads.
All of it stops with Reduce Motion. Grids drop columns at larger text sizes.

Store, Watchlist, Collection and Account draw their own large title right
under the status bar (`src/components/tab-title.tsx`), so there is no empty
row above it. Search keeps the navigation bar for its search field, with a
small title in the bar.

Buttons, menus, pickers, the account form and empty states are SwiftUI views
from `@expo/ui`, and the tab bar and headers are UIKit's, so iOS draws them
in its own current style: Liquid Glass on iOS 26 and the iOS 27 look on iOS 27.

## How it talks to VAL Checker

| What | Where |
| --- | --- |
| Sign-in | Supabase email code (`signInWithOtp`, `shouldCreateUser: false`) |
| Catalog | Supabase tables `weapons`, `skins`, `skin_chromas`, `content_tiers`, under the existing "catalog readable" RLS |
| Watchlist | Supabase table `watchlist`, under the existing "own watchlist" RLS, scoped by `connection_id` like the website |
| Riot accounts | Website route `GET /api/mobile/riot-accounts` with the Supabase access token |
| Store | Website route `GET /api/mobile/store`, the last store the website recorded; it never contacts Riot |

The app needs both routes, and the sign-in code in the email, deployed.

## Run it on an iPhone

You need Node 22+, the free **Expo Go** app on the iPhone, and the phone and
computer on the same Wi-Fi.

```shell
cd mobile
npm install
copy .env.example .env.local   # Windows; cp on macOS/Linux
```

Fill `.env.local` with the same public values the website uses
(`NEXT_PUBLIC_SUPABASE_URL` and the publishable key) and the website address.
Never put a secret or service-role key here.

```shell
npx expo start
```

Scan the QR code with the iPhone camera and open it in Expo Go. If the school
or home network blocks it, use `npx expo start --tunnel`.

To install it as its own app (TestFlight), build it with EAS like Stay Focused:
`npx eas-cli@latest build --platform ios --profile preview`. Change
`ios.bundleIdentifier` in `app.json` first if you want a different one.

## Checks

```shell
npm run typecheck
npm run lint
```
