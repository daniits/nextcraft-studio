# codeaxiis-ui

Cross-platform UI components for React Native (iOS/Android/Expo) and React web (Vite, Next.js).
Components are written with React Native primitives (`View`, `Text`, `Pressable`); on the web they render through `react-native-web`.

## Install

```bash
npm install codeaxiis-ui
```

**React Native / Expo:** works as-is.

**Vite (web):** `npm install react-native-web`, then in `vite.config.ts`:

```ts
resolve: { alias: { 'react-native': 'react-native-web' } }
```

**Next.js (16+, Turbopack):** `npm install react-native-web`, then in `next.config.ts`:

```ts
const nextConfig = {
  transpilePackages: ['codeaxiis-ui', 'react-native-web'],
  turbopack: { resolveAlias: { 'react-native': 'react-native-web' } },
};
```

Components ship with `"use client"`, so they can be imported from Server Components too.

## Button

One component for every kind of button. Pick it with `type`; each type has its own props, and your editor only suggests (and TypeScript only accepts) the ones that apply.

```tsx
import { Button } from 'codeaxiis-ui';

<Button text="Save" onPress={save} />
<Button type="glow" text="Join" />
<Button type="send" onPress={send} />
<Button type="social" provider="google" />
```

| `type` | What it is |
| --- | --- |
| *(none)* / `'default'` | Standard button: variants, colours, sizes, icons, badge, loading |
| `'toggle'` | Stays pressed: like, follow, filter chips |
| `'fab'` | Floating action button in a corner of its parent |
| `'gradient'` | Gradient background |
| `'social'` | "Continue with Google / Apple / Facebook / Microsoft / GitHub / X" |
| `'dropdown'` | Opens a menu of actions |
| `'split'` | Main action plus an arrow with more actions |
| `'hold'` | Press and hold to confirm |
| `'delete'` | Trash-can animation, then disappears |
| `'download'` | Round icon button with hover animation and tooltip |
| `'back-to-top'` | Round button that stretches into a labelled pill |
| `'glow'` | Pill that fills, spreads its letters and glows |
| `'send'` | Paper plane that turns and flies to the centre |

On the web every button shows hover/press feedback and a focus ring for keyboard (Tab) focus only. On touch screens hover effects run on press. Animations respect the OS "reduce motion" setting.

### Default button

```tsx
<Button text="Save" onPress={save} loading={saving} />
<Button text="Cancel" variant="outlined" color="secondary" />
<Button text="Get started" rounded="full" size="lg" renderRightIcon={({ color, size }) => <ArrowRight color={color} size={size} />} />
<Button accessibilityLabel="Notifications" variant="tonal" renderLeftIcon={BellIcon} badge={3} />
```

| Prop | Type | Default |
| --- | --- | --- |
| `text` | `string` (leave out, with an icon, for an icon button) | — |
| `variant` | `'filled' \| 'tonal' \| 'outlined' \| 'text' \| 'elevated' \| 'link' \| 'icon-only'` | `'filled'` |
| `color` | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'info' \| 'light' \| 'dark'` | `'primary'` |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` (height, padding, font, icon) | `'md'` |
| `rounded` | `'none' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | `'md'`, `'full'` for icon buttons |
| `fullWidth` | `boolean` | `false` |
| `shadow` | `boolean` (always on for `elevated`) | `false` |
| `textSize` | overrides the font size from `size` | — |
| `fontWeight` | `'normal' \| 'medium' \| 'bold'` | `'medium'` |
| `loading` | `boolean` (spinner, blocks presses, keeps width) | `false` |
| `disabled` | `boolean` | `false` |
| `renderLeftIcon` / `renderRightIcon` | element, or `({ color, size }) => element` | — |
| `badge` | number / text in a corner bubble; `true` = dot; hidden for 0 / false | — |
| `badgeColor` / `badgeMax` | palette colour / numbers above show as `max+` | `'danger'` / `99` |
| `animation` | `'none' \| 'scale'` (shrinks on press) | `'none'` |
| `foregroundColor` | overrides the text / icon / spinner colour | — |
| `background` | element drawn behind the content, clipped to the shape | — |
| `style` / `textStyle` | `ViewStyle` / `TextStyle` overrides | — |

Plus all `Pressable` props (`onPress`, `testID`, `hitSlop`, ...). Icon buttons need `accessibilityLabel`. `light` is meant for dark backgrounds.

### `type="toggle"`

```tsx
<Button type="toggle" text="Follow" rounded="full" />
<Button type="toggle" text="Like" selected={liked} onChange={setLiked} color="danger" />
```

Default-button props, plus `selected` / `defaultSelected`, `onChange(selected)`, `selectedVariant` (`'filled'`) and `unselectedVariant` (`'outlined'`).

### `type="fab"`

```tsx
<Button type="fab" icon={PlusIcon} accessibilityLabel="Add" />
<Button type="fab" icon={PencilIcon} text="Compose" placement="bottom-left" color="dark" />
```

`icon`, `text` (extended pill), `placement` (`'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'none'`), plus default-button props (`size` = `'lg'`, `rounded` = `'full'`).

### `type="gradient"`

```tsx
<Button type="gradient" text="Get Pro" colors={['#7c3aed', '#db2777']} angle={90} />
```

CSS `background-image` on the web and `experimental_backgroundImage` on React Native 0.79+ (new architecture), no extra dependency. For older native setups pass `GradientComponent={LinearGradient}` from expo-linear-gradient. Text colour is picked from the first colour unless `textColor` is set.

### `type="social"`

```tsx
<Button type="social" provider="google" fullWidth onPress={signInWithGoogle} />
```

Providers: `google`, `apple`, `facebook`, `microsoft`, `github`, `x`, in brand colours with dark-mode versions. Text defaults to "Continue with <Provider>". The built-in marks are simple stand-ins; Google's and Apple's guidelines require their official logos, so pass them with `icon`.

### `type="dropdown"` and `type="split"`

```tsx
const items = [
  { label: 'Edit', onPress: edit },
  { label: 'Delete', onPress: remove, destructive: true },
];

<Button type="dropdown" text="Actions" items={items} />
<Button type="split" text="Save" onPress={save} items={[{ label: 'Save as draft', onPress: saveDraft }]} />
```

Menu items: `{ label, onPress, icon?, destructive?, disabled? }`. The menu opens under the button (flips above near the bottom of the screen) and closes on selection, outside press, Esc or Android back. Dropdown takes default-button props plus `menuAlign`; split takes `text`, `onPress`, `items`, `variant`, `color`, `size`, `rounded`, `renderLeftIcon`, `loading`, `disabled`, `menuLabel`.

### `type="hold"`

```tsx
<Button type="hold" text="Hold to delete" holdDuration={1500} onConfirm={deleteAccount} />
```

A fill sweeps across while held; releasing early cancels. Screen-reader users confirm with the normal activate gesture. Props: `text`, `confirmedText`, `holdDuration`, `onConfirm`, `variant` (`'filled' | 'tonal' | 'outlined'`), `color` (`'danger'`), `size`, `rounded`, `fullWidth`, `disabled`, `renderLeftIcon`.

### `type="delete"`

```tsx
<Button type="delete" onDelete={() => removeItem(id)} />
<Button type="delete" variant="outlined" text="Remove" size="sm" rounded="full" onDelete={...} />
```

The bin grows and opens, the label flies into it, the lid shuts and the button fades away; `onDelete` fires when the animation ends. Props: `text` (`'Delete'`), `variant` (`'filled' | 'outlined'`), `size`, `rounded`, `fontWeight`, `disabled`, `onDelete`, `onPress` (fires before the animation), `hideOnComplete` (`true`), `style`, `textStyle`.

### `type="download"`

```tsx
<Button type="download" onPress={download} />
<Button type="download" accentColor="#965eff" tooltip="Export PDF" tooltipPlacement="top" />
```

Round dark button: on hover it fills with the accent colour, grows slightly and glows, the arrow slides in and a tooltip appears (long press on touch screens). Props: `tooltip` (`'Download'`, also the accessible name), `tooltipPlacement` (`'right' | 'left' | 'top' | 'bottom'`), `size` (`'lg'`), `color` or `accentColor`, `backgroundColor` (`'#1b1b1b'`), `icon`, `disabled`.

### `type="back-to-top"`

```tsx
<Button type="back-to-top" />
<Button type="back-to-top" accentColor="#b5a0ff" text="Scroll up" />
```

Round button with a soft ring that stretches into a pill: the arrow slides out, then the label rises in. With no `onPress`, on the web it smooth-scrolls the page to the top; in an app pass `onPress={() => scrollRef.current?.scrollTo({ y: 0 })}`. Props: `text` (`'Back to Top'`), `icon`, `size` (`'lg'`), `color` or `accentColor`, `backgroundColor` (`'#141414'`), `textColor`, `ring` (`true`), `disabled`.

### `type="glow"`

```tsx
<Button type="glow" text="Join" accentColor="#5d18dc" />
```

White pill with uppercase, spaced letters. On hover it fills with the accent colour, the letters spread out and it glows; pressing pushes it down. Props: `text`, `size` (`'sm' | 'md' | 'lg'`), `color` or `accentColor`, `backgroundColor`, `textColor`, `uppercase` (`true`), `fullWidth`, `disabled`, `style`, `textStyle`.

### `type="send"`

```tsx
<Button type="send" onPress={send} />
<Button type="send" text="Send message" accentColor="#4169e1" size="lg" />
```

The label slides out, the paper plane turns forward, moves to the centre (whatever the label length) and floats. Props: `text` (`'Send'`), `icon`, `size` (`'sm' | 'md' | 'lg'`), `color` or `accentColor`, `textColor`, `rounded` (`'xl'`), `disabled`, `style`, `textStyle`.

## Input

One text field for every kind of input. `type` sets the right keyboard and autofill on mobile and adds extras.

```tsx
import { Input } from 'codeaxiis-ui';

<Input label="Name" />
<Input type="email" label="Email" value={email} onChangeText={setEmail} error={emailError} required />
<Input type="password" label="Password" helperText="At least 8 characters" />
<Input type="search" placeholder="Search products" rounded="full" />
<Input variant="wave" label="Name" />
<Input variant="notched" label="First Name" />
<Input type="search" variant="command" shortcut="/" placeholder="Type here..." />
<Input type="search" variant="soft" placeholder="Type your text" onSearch={search} />
<Input type="search" variant="pill" voice placeholder="Search" onSearch={search} />
<Input type="textarea" label="Message" rows={4} maxLength={200} showCount />
<Input type="message" placeholder="Message..." onSend={sendMessage} onAttach={attachFiles} />
```

| `type` | Adds |
| --- | --- |
| `'text'` (default) | plain field |
| `'password'` | hidden text with a show / hide eye button, password autofill |
| `'email'` | email keyboard, no auto-capitalise, email autofill |
| `'number'` | decimal keypad |
| `'phone'` | phone keypad, phone autofill |
| `'url'` | URL keyboard |
| `'search'` | search icon, clear (×) button, "search" return key |
| `'textarea'` | multi-line, `rows` visible lines |
| `'message'` | chat composer: send button (and Enter) call `onSend(text)` then clear the box; `onAttach` adds a + button with a tooltip that opens the file picker on the web |

| Prop | Type | Default |
| --- | --- | --- |
| `label` | floats to the top when focused or filled | — |
| `variant` | `'outlined' \| 'filled' \| 'underline' \| 'wave' \| 'command' \| 'soft' \| 'notched' \| 'bounce' \| 'pill' \| 'solid' \| 'card' \| 'cyber' \| 'ai' \| 'gradient'` (wave: label letters float up one by one, bar grows from the centre; command: soft filled field, search icon slides in as you type; soft: light pill with a soft shadow, search button on the right; notched: Material outline, the label sits on the border; bounce: full-size letters spring up one by one, the line lights up; pill: white search-bar pill, shadow on hover; solid: tinted pill that clears to an accent outline on focus; card: shadow card whose icon spins on hover; cyber: terminal field with brackets, scan line, data stream and a glitching label; ai: AI-chat composer for `type="message"`; gradient: gradient border, deep shadow, sparkles that pop on hover / focus) | `'outlined'` |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` |
| `rounded` | `'none' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | `'md'` |
| `color` | palette colour for the focused border and label | `'primary'` |
| `labelBackground` | `notched`: colour behind the floated label so it cuts the border; set to your card colour on cards | theme background |
| `helperText` | hint under the field | — |
| `error` | `true`, or a message shown instead of the helper text | — |
| `required` | adds a red `*` to the label | `false` |
| `disabled` / `readOnly` | `boolean` | `false` |
| `clearable` | × button that empties the field | on for `search` |
| `maxLength` + `showCount` | `12/40` counter under the field | — |
| `rows` | visible lines for `textarea` | `4` |
| `renderLeftIcon` / `renderRightIcon` | element, or `({ color, size }) => element` | — |
| `voice` | mic button; on the web types what the user says (browser speech recognition, Chrome / Edge / Safari) and then calls `onSearch`; elsewhere calls `onVoicePress` | `false` |
| `voiceLang` / `onVoicePress` / `voiceLabel` | recognition language (`'en-US'`, `'ur-PK'`…), fallback handler, mic button name | browser language / — / `'Search by voice'` |
| `onSearch` | `search` type: called with the text on Enter, and by the right-hand search button of the `soft` variant | — |
| `onSend` / `onAttach` | `message` type: send the text / attach files (web passes the picked files; native calls it with none so you can open your own picker) | — |
| `attachAccept` / `attachLabel` / `sendLabel` | file types for the picker, tooltip text, send button name | `'image/*'` / `'Add an image'` / `'Send'` |
| `shortcut` | key that focuses the field from anywhere on the page (web), shown as a key cap: `'/'`, `'k'`, `'mod+k'` (Cmd on Mac, Ctrl elsewhere); Esc leaves the field | — |
| `expandOnFocus` / `collapsedWidth` / `expandedWidth` | start narrow and widen while focused or filled | `false` / `160` / `300` |
| `attachActions` | `ai` variant: quick attach buttons shown left of the box while idle, `{ icon, label, onPress }[]` | — |
| `onVoiceChange` | `ai` variant: voice conversation card opened (`true`) / closed (`false`); on the web it also listens and sends what was said | — |
| `suggestions` | dropdown under the focused field: `{ title?, layout?: 'list' \| 'cards', items: { label, value?, image?, meta?, onPress? }[] }[]`; choosing fills the field and calls `onSearch` for search | — |
| `onSuggestionPress` | called with the chosen suggestion | — |
| `actions` | extra icon buttons on the right, `{ icon, label, onPress }[]` (e.g. search by image) | — |
| `searchPosition` | `soft` search: search button `'left'` or `'right'` | `'right'` |
| `gradientColors` | `gradient` variant border colours | purple → orange |
| `fullWidth` | stretch to the parent's width | `true` |
| `style` / `inputStyle` | container / text overrides | — |

Plus all `TextInput` props (`value`, `defaultValue`, `onChangeText`, `onSubmitEditing`, `autoFocus`, ...). A `ref` gives you the underlying `TextInput` (`ref.current.focus()`).

## ButtonGroup

Joined buttons with one selected (segmented control).

```tsx
import { ButtonGroup } from 'codeaxiis-ui';

<ButtonGroup
  value={view}
  onChange={setView}
  options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]}
/>
```

Props: `options` (`{ value, label?, icon?, accessibilityLabel?, disabled? }[]`), `value`, `onChange`, `color`, `size`, `rounded`, `selectedVariant`, `unselectedVariant`, `fullWidth`, `style`.

## Theming and dark mode

Wrap the app once. Without a provider, components use the default light theme.

```tsx
import { ThemeProvider } from 'codeaxiis-ui';

<ThemeProvider mode="system" theme={{ palette: { primary: '#E2B65E' } }}>
  <App />
</ThemeProvider>
```

- `mode`: `'light' | 'dark' | 'system'` (system follows the device / browser).
- `theme`: brand overrides for `palette` (primary, secondary, success, warning, danger, info, light, dark), `onPalette` and `colors` (text, textMuted, background, surface, border, focusRing, backdrop).
- `darkTheme`: extra overrides used only in dark mode.
- Text on a custom colour is picked automatically (white or near-black, whichever has better contrast).
- `useTheme()` returns the current theme for your own components; `createTheme(mode, overrides)` builds one outside React.

Theme tokens are exported too: `import { palette, colors, spacing, borderRadius, withAlpha, getContrastText } from 'codeaxiis-ui'`.

## Develop

```bash
npm install
npm run dev     # web playground at http://localhost:5173 (playground/main.tsx)
npm run build   # outputs dist/ (ESM + CJS + .d.ts)
```

### Test locally without publishing

```bash
npm run build && npm pack          # creates codeaxiis-ui-0.3.0.tgz
cd ../some-app && npm install ../codeaxiis-ui/codeaxiis-ui-0.3.0.tgz
```

(`npm pack` avoids the duplicate-React problems `npm link` often causes, especially with Metro.)

## License

MIT © Codeaxiis
