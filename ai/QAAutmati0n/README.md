# Design QA Agent

A web tool that logs into your app, moves through its screens, compares each one with the Figma design, and produces a PDF report with annotated screenshots of everything that does not match.

## What it checks

| Check | How |
|---|---|
| Font family | The declared CSS font **and** the font Chrome actually painted, so a web font that failed to load shows up as "Font not loaded" |
| Font size, weight, line height, letter spacing | Computed styles vs the Figma text layer |
| Text color, button color, background | Computed colors vs the Figma fills (a Figma button can be an auto-layout frame or a group with a rectangle behind the text) |
| Text content | Typos or reworded copy ("Social media" vs "Social networks") |
| Spacing | Vertical gap between each element and the one below it |
| Alignment | Horizontal position of each text and container vs Figma (a whole-page shift is ignored; only elements that moved on their own are reported) |
| Gap, padding, width/height, corner radius, background | Live container vs the matching Figma frame (cards, buttons, inputs) |
| Missing on live | Figma text that is not on the page |
| Not in Figma | Live text that is not in the design (off by default in the report filters) |
| Popups / modals | Each popup the agent opens (`role="dialog"`, `<dialog>`, `aria-modal`, or a fixed card over a dimmed backdrop): its fonts and its width, height and corner radius vs Figma, and whether it closes with Esc and with its own close button |
| Behaviour (Click everything mode) | Broken links (4xx/5xx pages), clicks that trigger server errors or failed requests, JavaScript errors, and buttons that do nothing |

Each live screen is matched to its closest Figma frame by text. The report gives a **design match score** (the share of checks that passed), and each issue comes with a visual diff (font samples, color swatches, spacing bars). The preview compares Figma and live **side by side**, with a **swipe** slider, or as an **overlay** with an optional "Difference" blend that shows every pixel that changed. Click an issue (or use ↑ ↓) to highlight it on the screenshots.

## Setup

Requires Node.js 20.12 or newer.

```bash
npm run setup     # installs packages + Chromium
npm start         # http://localhost:3000 (or `npm run dev` to restart on code changes)
```

## Using it

1. **Figma.** Paste a personal access token (Figma → Settings → Security → Personal access tokens, scope *File content: read*), or configure OAuth in `.env` (see `.env.example`). Then paste the link to the Figma **frame** or the **section** holding your screens (right-click → Copy link; the link must include `node-id`).
2. **Website & login.** The testing link is where the agent starts, usually the login page. Add a test account's email and password, or leave them empty if there is no login. **Login steps** defaults to *Email → Continue → Password*: the agent types the email, clicks Continue / Sign In, waits for the password screen, then signs in (it fills both at once if the password field is already on the page). If the app asks for a one-time code instead of a password, or shows an error, the run stops and tells you what the page said. "Also compare the login page itself" includes the login screen in the report.
3. **Screens to check.** Pick how the agent moves through the app after login:
   - **Click everything (full app test):** on every page it clicks each button, tab and menu item, fills forms with test data (optionally your own test email), and checks every page, popup and panel that appears. Delete, Remove, Log out, Pay, Checkout and Unsubscribe are never clicked, and forms are only submitted if you allow it. Limits: *Max clicks* and *Max screens*.
   - **Walk forward:** fills forms and clicks Next/Continue (surveys, onboarding, wizards). It stops before the final Submit unless you enable it under Advanced settings.
   - **Explore links:** opens the same-site pages linked from menus. Logout, delete and unsubscribe links are skipped.
   - **My steps:** your own list, e.g. *Open* `/dashboard`, *Click* `Projects`, *Click* `New project`. Each step's screen is checked.
   - **Just this page:** only the start page, or the page after login.
4. **What to check.** Pick the checks to run: Font size, Font family and Popups / modals are on by default; Weight & line height, Colors, Spacing & layout, Text content and Links & errors can be switched on. The report and the design match score only count the checks you picked.
5. Click **Start audit** and watch the live feed.

Each screen is matched to its closest Figma frame by its text, so one Figma section can hold all your screens.

### The report

- **PDF and HTML report:** a summary, then each screen with the Figma design and the live screenshot side by side, numbered markers on both, and a table that explains each number in plain words ("Font size is 24px, Figma has 28px", "Gap is 6px bigger than Figma", "Button color is #333333, Figma has #5B4CF0").
- **Annotated screenshots:** one PNG per screen with the numbered markers and their explanations.
- **Design match %:** the share of style checks that passed. **Pixel match %:** the share of identical pixels, with a pixel-diff image (when the Figma frame and the browser have the same width).
- In the app you can also swipe or overlay Figma on the live page, filter by severity or category, and step through issues with ↑ ↓.

If login or the Next button is not detected automatically, set custom CSS selectors under **Advanced settings**. If a run stops part way (for example a step's button is missing), the report still covers the screens captured before that, with a warning. If it fails before any screen, the run view shows what the browser was showing.

## Try it without your app

```bash
npm run demo      # sample app: login, dashboard, profile, help and a 3-step survey on http://localhost:4000
```

Login: `demo@example.com` / `demo1234`. Use `http://localhost:4000/login` as the testing link: it is a two-step login (email → Continue → password); `/login-classic` has both fields on one page, and `otp@example.com` shows a one-time-code screen. The dashboard has three popups: a correct one, one with the wrong font and width that ignores Esc, and one that cannot be closed.

## Notes

- Passwords and Figma tokens are kept in server memory only and never written to disk. Reports (JSON + screenshots) are saved in `reports/`.
- The server listens on `localhost` only. Set `HOST=0.0.0.0` only on a trusted network.
- **View** (next to Login steps): *Desktop*, *Mobile (phone)* or *Auto*. Mobile opens the app as a phone (touch, mobile user agent) at the width of the first Figma frame under 600px wide, or 390px. Auto picks mobile when the Figma design is phone-sized. *Browser width* under Advanced overrides the width.
- A screen is compared with the Figma frame whose texts match it best. If none matches, the live view and the report name the closest frame and how much of its text was found. Usually the Figma link points to another page's design. If the link points to **one single frame**, that frame is always used.
- Tolerances (in `src/compare.js`): font size ±0.5px, line height ±1px, spacing/padding/size ±2px, color ±10 per RGB channel.
- Figma layers with mixed styles inside one text box are compared by their base style.

## Project layout

```
server.js         Express server: Figma connect (token/OAuth), audit jobs, live log (SSE), reports
src/figma.js      Reads frames, text styles and auto-layout from the Figma API; exports frame images
src/agent.js      Playwright agent: login, then walk / explore / your steps, capturing styles + screenshots
src/crawler.js    "Click everything": clicks each safe button and link, records broken links and errors
src/modal.js      Finds the open popup and tests that it closes with Esc / its close button
src/compare.js    Matches Figma layers to live elements and lists the differences
src/visual.js     Pixel comparison of each Figma frame with its screenshot
src/export.js     PDF + HTML report and annotated screenshots
src/audit.js      Runs everything above and saves the report
public/           The web UI
demo/             Sample survey app for trying the tool
```
