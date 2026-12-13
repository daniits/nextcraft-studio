import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
import {
  Button,
  ButtonGroup,
  Input,
  ThemeProvider,
  useTheme,
  type ButtonColor,
  type ButtonIconRenderProps,
  type ButtonRounded,
  type ButtonSize,
  type ButtonVariant,
  type SocialProvider,
  type ThemeInput,
} from '../src';

// Text glyphs stand in for a vector icon library (lucide-react-native, @expo/vector-icons, ...).
const glyph = (char: string) => ({ color, size }: ButtonIconRenderProps) => (
  <Text style={{ color, fontSize: size, lineHeight: size + 2 }}>{char}</Text>
);
const Plus = glyph('+');
const Heart = glyph('♥');
const Star = glyph('★');
const Arrow = glyph('→');
const Check = glyph('✓');
const Bell = glyph('🔔');
const Cart = glyph('🛒');
const Pencil = glyph('✎');
const Copy = glyph('⧉');
const Trash = glyph('🗑');
const Share = glyph('⇪');
const CameraIcon = glyph('📷');
const ImageIcon = glyph('🖼');
const FolderIcon = glyph('📁');

const COLORS: ButtonColor[] = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'dark'];
const TEXT_VARIANTS: ButtonVariant[] = ['filled', 'tonal', 'outlined', 'text', 'elevated', 'link'];
const ICON_VARIANTS: ButtonVariant[] = ['filled', 'tonal', 'outlined', 'elevated', 'icon-only'];
const ROUNDED: ButtonRounded[] = ['none', 'sm', 'md', 'lg', 'xl', 'full'];
const SIZES: ButtonSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];
const PROVIDERS: SocialProvider[] = ['google', 'apple', 'facebook', 'microsoft', 'github', 'x'];

const BRANDS: Record<string, ThemeInput | undefined> = {
  Default: undefined,
  'PingGo gold': { palette: { primary: '#E2B65E', secondary: '#4A615D' } },
  Purple: { palette: { primary: '#7c3aed' } },
};

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: 12,
        padding: 20,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.text }}>{title}</Text>
        {note && <Text style={{ fontSize: 13, color: theme.colors.textMuted }}>{note}</Text>}
      </View>
      {children}
    </View>
  );
};

const Row = ({ label, children }: { label?: string; children: ReactNode }) => {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      {label && <Text style={{ width: 90, fontSize: 12, color: theme.colors.textMuted }}>{label}</Text>}
      {children}
    </View>
  );
};

const Log = ({ message }: { message: string }) => {
  const theme = useTheme();
  return <Text style={{ fontSize: 13, color: theme.colors.textMuted }}>{message || ' '}</Text>;
};

const INITIAL_FILES = ['invoice-march.pdf', 'holiday-photo.jpg', 'notes.txt'];

const Gallery = ({
  mode,
  setMode,
  brand,
  setBrand,
}: {
  mode: 'light' | 'dark' | 'system';
  setMode: (m: 'light' | 'dark' | 'system') => void;
  brand: string;
  setBrand: (b: string) => void;
}) => {
  const theme = useTheme();
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState(INITIAL_FILES);
  const [view, setView] = useState<'day' | 'week' | 'month'>('week');
  const [liked, setLiked] = useState(false);
  const [log, setLog] = useState('');
  const [notifications, setNotifications] = useState(3);
  const [email, setEmail] = useState('');
  const [chat, setChat] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const emailError = email.length > 0 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'Enter a valid email address' : undefined;

  useEffect(() => {
    document.body.style.backgroundColor = theme.colors.background;
  }, [theme]);

  const fakeRequest = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 1500);
  };

  const menuItems = [
    { label: 'Edit', icon: Pencil, onPress: () => setLog('Menu: Edit') },
    { label: 'Duplicate', icon: Copy, onPress: () => setLog('Menu: Duplicate') },
    { label: 'Share', icon: Share, onPress: () => setLog('Menu: Share') },
    { label: 'Archive (disabled)', disabled: true, onPress: () => {} },
    { label: 'Delete', icon: Trash, destructive: true, onPress: () => setLog('Menu: Delete') },
  ];

  return (
    <View style={{ padding: 24, gap: 20, maxWidth: 1100, marginHorizontal: 'auto', width: '100%' }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 28, fontWeight: '700', color: theme.colors.text }}>codeaxiis-ui · Buttons</Text>
        <Text style={{ color: theme.colors.textMuted }}>
          Every variant, colour, shape, size and state. Hover with the mouse, press Tab for the keyboard focus ring.
        </Text>
      </View>

      <Section title="Theme" note="ThemeProvider: mode + brand colours. Everything below follows it.">
        <ButtonGroup
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
        <ButtonGroup
          value={brand}
          onChange={setBrand}
          color="secondary"
          selectedVariant="tonal"
          options={Object.keys(BRANDS).map((b) => ({ value: b, label: b }))}
        />
      </Section>

      <Section title="Inputs: variants" note="Floating label, focus colour and glow, hover border">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input label="Outlined" placeholder="Type something" />
          <Input label="Filled" variant="filled" placeholder="Type something" />
          <Input label="Underline" variant="underline" placeholder="Type something" />
          <Input placeholder="No label, just a placeholder" rounded="full" />
        </View>
      </Section>

      <Section title="Inputs: pill search bar" note="Hover: border fades, shadow lifts. Mic uses browser speech recognition (Chrome / Edge / Safari): speak and it types, then searches.">
        <View style={{ gap: 14, maxWidth: 480 }}>
          <Input
            type="search"
            variant="pill"
            voice
            placeholder="Search"
            onSearch={(q) => setLog(`Searching for: ${q}`)}
            onVoicePress={() => setLog('Voice not supported in this browser: open your own voice input here')}
          />
          <Input type="search" variant="pill" placeholder="Pill without mic" size="lg" />
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: suggestions dropdown" note="Focus the field: recent searches and result cards drop down. Pick one to fill the field and search.">
        <View style={{ gap: 14, maxWidth: 560, paddingBottom: 300 }}>
          <Input
            type="search"
            placeholder="Focus me"
            size="lg"
            rounded="lg"
            color="success"
            onSearch={(q) => setLog(`Searching for: ${q}`)}
            suggestions={[
              {
                title: 'Last searches',
                items: [{ label: 'react native animations' }, { label: 'codeaxiis-ui button types' }],
              },
              {
                title: 'Extended searches',
                layout: 'cards',
                items: [
                  {
                    label: 'Building a cross-platform UI library',
                    image: <Text style={{ color: '#11BE86', margin: 8, marginTop: 32, fontSize: 11 }}>YOUR IMAGE HERE</Text>,
                    meta: [{ icon: glyph('📅'), text: '18.04.2024' }, { icon: glyph('👁'), text: '806' }],
                  },
                ],
              },
            ]}
          />
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: search with mic and camera" note="Soft pill, search button on the left, mic (voice) and a search-by-image action; icons turn accent on hover.">
        <View style={{ gap: 14, maxWidth: 480 }}>
          <Input
            type="search"
            variant="soft"
            searchPosition="left"
            voice
            color="danger"
            placeholder="Search..."
            onSearch={(q) => setLog(`Searching for: ${q}`)}
            onVoicePress={() => setLog('Voice not supported here')}
            actions={[{ icon: glyph('📷'), label: 'Search by image', onPress: () => setLog('Search by image') }]}
          />
        </View>
      </Section>

      <Section title="Inputs: AI search (glow)" note="Multicolour border keeps spinning, faster on hover / focus; hints rotate while empty. Ask: it spins fast with a spinner for 2 s.">
        <View style={{ gap: 24, maxWidth: 480, paddingVertical: 12 }}>
          <Input
            type="search"
            variant="glow"
            size="lg"
            placeholders={['Ask anything...', 'Summarise this article', 'Plan a 3 day trip to Hunza', 'Explain React Native in simple words']}
            loading={asking}
            onSearch={(q) => {
              if (!q) return;
              setAsking(true);
              setLog(`Asking AI: ${q}`);
              setTimeout(() => setAsking(false), 2000);
            }}
          />
          <Input variant="glow" type="message" placeholder="Custom colours, message type" glowColors={['#22d3ee', '#a855f7', '#22d3ee']} onSend={(m) => setLog(`Sent: ${m}`)} />
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: gradient (AI sparkles)" note="Gradient border, deep shadow; hover or focus and the sparkles pop one by one.">
        <View style={{ gap: 20, maxWidth: 420 }}>
          <Input variant="gradient" placeholder="What can I help you with?" size="lg" />
          <Input variant="gradient" placeholder="Custom colours" gradientColors={['#22d3ee', '#a855f7']} />
        </View>
      </Section>

      <Section title="Inputs: solid (Twitter style)" note="Tinted pill; on focus it clears to an accent outline. Clear button is an accent circle.">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input type="search" variant="solid" placeholder="Search twitter" />
          <Input type="search" variant="solid" placeholder="Search with success colour" color="success" defaultValue="react native" />
        </View>
      </Section>

      <Section title="Inputs: expand on focus" note="Starts narrow and widens while focused or filled (works with any variant).">
        <View style={{ gap: 14 }}>
          <Input type="search" variant="command" expandOnFocus placeholder="Search..." />
          <Input type="search" variant="pill" expandOnFocus collapsedWidth={140} expandedWidth={360} placeholder="Search" />
        </View>
      </Section>

      <Section title="Inputs: card" note="Shadow deepens on hover, a border appears, and the icon spins.">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input type="email" variant="card" placeholder="Email" />
          <Input variant="card" placeholder="Your name" renderLeftIcon={Star} />
        </View>
      </Section>

      <Section title="Inputs: cyber" note="Focus it: brackets grow, glow, scan line, data stream, glitching label.">
        <View style={{ gap: 36, maxWidth: 380, padding: 8, backgroundColor: '#0d0d0d', borderRadius: 12, paddingVertical: 24 }}>
          <Input variant="cyber" label="ACCESS_CODE" />
          <Input variant="cyber" type="password" label="Passphrase" color="danger" />
        </View>
      </Section>

      <Section title="Inputs: AI composer" note="Idle: quick attach icons. Focus: a + slides in. Type: gradient send. Voice: animated conversation card (press it to cancel).">
        <View style={{ gap: 10, maxWidth: 380, paddingVertical: 150, alignItems: 'flex-end' }}>
          {chat.map((m, i) => (
            <View key={i} style={{ backgroundColor: '#9147ff', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14 }}>
              <Text style={{ color: '#ffffff' }}>{m}</Text>
            </View>
          ))}
          <View style={{ width: '100%' }}>
            <Input
              type="message"
              variant="ai"
              voice
              placeholder="Ask Anything..."
              onSend={(m) => setChat((c) => [...c, m])}
              onAttach={(files) => setLog(files?.length ? `Attached: ${files.map((f) => f.name).join(', ')}` : 'Attach pressed')}
              onVoiceChange={(on) => setLog(on ? 'Voice conversation started' : 'Voice conversation ended')}
              attachActions={[
                { icon: CameraIcon, label: 'Take a photo', onPress: () => setLog('Camera') },
                { icon: ImageIcon, label: 'Choose a photo', onPress: () => setLog('Photo library') },
                { icon: FolderIcon, label: 'Choose a file', onPress: () => setLog('Files') },
              ]}
            />
          </View>
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: soft" note="Light pill, soft shadow on hover and focus. Search button on the right calls onSearch.">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input type="search" variant="soft" placeholder="Type your text" onSearch={(q) => setLog(`Searching for: ${q}`)} />
          <Input variant="soft" label="Soft with a label" />
          <Input variant="soft" type="email" placeholder="Email for updates" size="lg" />
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: message box" note="Type and press Enter or the plane to send. Hover the + for its tooltip; it opens the file picker.">
        <View style={{ gap: 10, maxWidth: 420 }}>
          {chat.map((m, i) => (
            <View
              key={i}
              style={{ alignSelf: 'flex-end', backgroundColor: theme.palette.primary, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, maxWidth: '80%' }}
            >
              <Text style={{ color: theme.onPalette.primary }}>{m}</Text>
            </View>
          ))}
          <Input
            type="message"
            placeholder="Message..."
            onSend={(m) => setChat((c) => [...c, m])}
            onAttach={(files) => setLog(files?.length ? `Attached: ${files.map((f) => f.name).join(', ')}` : 'Attach pressed')}
          />
          <Input type="message" placeholder="Without attach, outlined" variant="outlined" rounded="full" onSend={(m) => setLog(`Sent: ${m}`)} />
          <Log message={log} />
        </View>
      </Section>

      <Section title="Inputs: command search" note="Press / anywhere on the page to jump in. Esc to leave. The icon slides in as you type.">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input type="search" variant="command" shortcut="/" placeholder="Type here..." />
          <Input type="search" variant="command" shortcut="mod+k" placeholder="Search docs" size="lg" />
          <Input variant="command" label="Command variant with a label" />
        </View>
      </Section>

      <Section title="Inputs: bounce" note="Full-size letters spring up one by one with an overshoot; the line lights up.">
        <View style={{ gap: 18, maxWidth: 420 }}>
          <Input variant="bounce" label="Username" />
          <Input variant="bounce" type="password" label="Password" color="info" />
          <Input variant="bounce" type="email" label="Email" required defaultValue="hi@codeaxiis.com" />
        </View>
      </Section>

      <Section title="Inputs: notched" note="Label moves onto the border. On a card, pass labelBackground={theme.colors.surface}.">
        <View style={{ gap: 18, maxWidth: 420, paddingTop: 6 }}>
          <Input variant="notched" label="First Name" labelBackground={theme.colors.surface} />
          <Input variant="notched" type="email" label="Email" required labelBackground={theme.colors.surface} />
          <Input variant="notched" type="password" label="Password" color="success" labelBackground={theme.colors.surface} />
          <Input variant="notched" label="Username" error="Already taken" defaultValue="daniyal" labelBackground={theme.colors.surface} />
        </View>
      </Section>

      <Section title="Inputs: wave" note="Letters float up one after another; the bar grows from the centre">
        <View style={{ gap: 18, maxWidth: 420 }}>
          <Input variant="wave" label="Name" />
          <Input variant="wave" type="email" label="Email address" required color="success" />
          <Input variant="wave" type="password" label="Password" />
          <Input variant="wave" label="Username" error="Already taken" defaultValue="daniyal" />
        </View>
      </Section>

      <Section title="Inputs: types" note="Right keyboard and autofill on mobile; extras per type">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input type="search" placeholder="Search products" rounded="full" />
          <Input type="password" label="Password" />
          <Input type="email" label="Email" />
          <Input type="phone" label="Phone" renderLeftIcon={glyph('☎')} />
          <Input type="number" label="Amount" renderRightIcon={glyph('$')} />
          <Input type="url" label="Website" placeholder="https://" />
          <Input type="textarea" label="Message" rows={3} maxLength={200} showCount helperText="Tell us what happened" />
        </View>
      </Section>

      <Section title="Inputs: states and sizes">
        <View style={{ gap: 14, maxWidth: 420 }}>
          <Input label="With helper text" helperText="We never share your email" />
          <Input label="Username" required error="This username is already taken" defaultValue="daniyal" />
          <Input label="Disabled" disabled defaultValue="Can't edit this" />
          <Input label="Read only" readOnly defaultValue="Visible but locked" />
          <Input label="Bio" maxLength={40} showCount clearable />
          <Input label="Success colour on focus" color="success" />
          <Input label="Small" size="sm" />
          <Input label="Large" size="lg" variant="filled" rounded="lg" />
        </View>
      </Section>

      <Section title="Inputs: login form" note="Input + Button together">
        <View style={{ gap: 14, maxWidth: 380 }}>
          <Input type="email" label="Email" value={email} onChangeText={setEmail} error={emailError} required />
          <Input type="password" label="Password" value={password} onChangeText={setPassword} required helperText="At least 8 characters" />
          <Button
            text="Sign in"
            fullWidth
            size="lg"
            disabled={!email || !password || !!emailError}
            onPress={() => setLog(`Signed in as ${email}`)}
          />
          <Log message={log} />
        </View>
      </Section>

      <Section title="1. Variants × colours" note="filled · tonal · outlined · text · elevated · link">
        {COLORS.map((c) => (
          <Row key={c} label={c}>
            {TEXT_VARIANTS.map((v) => (
              <Button key={v} text={v} variant={v} color={c} />
            ))}
          </Row>
        ))}
      </Section>

      <Section title="2. Rounded" note="none · sm · md · lg · xl · full (pill)">
        {(['filled', 'tonal', 'outlined'] as ButtonVariant[]).map((v) => (
          <Row key={v} label={v}>
            {ROUNDED.map((r) => (
              <Button key={r} text={r} variant={v} rounded={r} />
            ))}
          </Row>
        ))}
      </Section>

      <Section title="3. Sizes" note="xs · sm · md · lg · xl">
        <Row>
          {SIZES.map((s) => (
            <Button key={s} text={`Size ${s}`} size={s} />
          ))}
        </Row>
        <Row>
          {SIZES.map((s) => (
            <Button key={s} text={`Pill ${s}`} size={s} variant="outlined" rounded="full" />
          ))}
        </Row>
      </Section>

      <Section title="4. Icon buttons" note="Circle by default; any rounded value works">
        {ICON_VARIANTS.map((v) => (
          <Row key={v} label={v}>
            {SIZES.map((s) => (
              <Button key={s} variant={v} size={s} accessibilityLabel="Add" renderLeftIcon={Plus} />
            ))}
            <Button variant={v} rounded="md" accessibilityLabel="Favourite" renderLeftIcon={Heart} color="danger" />
            <Button variant={v} rounded="none" accessibilityLabel="Star" renderLeftIcon={Star} color="warning" />
          </Row>
        ))}
      </Section>

      <Section title="5. Buttons with icons">
        <Row>
          <Button text="Add item" renderLeftIcon={Plus} />
          <Button text="Continue" variant="tonal" renderRightIcon={Arrow} />
          <Button text="Favourite" variant="outlined" color="danger" renderLeftIcon={Heart} />
          <Button text="Rate us" variant="elevated" color="warning" renderLeftIcon={Star} renderRightIcon={Arrow} />
          <Button text="Done" variant="text" color="success" renderLeftIcon={Check} />
          <Button text="Get started" rounded="full" size="lg" renderRightIcon={Arrow} />
        </Row>
      </Section>

      <Section title="6. Badges" note="Count, 99+, dot. Press the bell to add a notification.">
        <Row>
          <Button
            variant="tonal"
            accessibilityLabel="Notifications"
            renderLeftIcon={Bell}
            badge={notifications}
            onPress={() => setNotifications((n) => n + 1)}
          />
          <Button variant="outlined" accessibilityLabel="Cart" renderLeftIcon={Cart} badge={150} badgeColor="primary" />
          <Button variant="icon-only" accessibilityLabel="Messages" renderLeftIcon={Bell} badge />
          <Button text="Inbox" variant="outlined" badge={notifications} />
          <Button text="Updates" badge="New" badgeColor="success" />
          <Button text="Clear" variant="text" onPress={() => setNotifications(0)} />
        </Row>
      </Section>

      <Section title="7. Full width">
        <Button text="Sign in" fullWidth size="lg" />
        <Button text="Create account" fullWidth size="lg" variant="outlined" />
      </Section>

      <Section title="8. States" note="Press 'Save' for a 1.5s loading state">
        <Row label="loading">
          <Button text="Save" loading={loading} onPress={fakeRequest} />
          {(['tonal', 'outlined', 'text', 'elevated'] as ButtonVariant[]).map((v) => (
            <Button key={v} text={v} variant={v} loading />
          ))}
        </Row>
        <Row label="disabled">
          {TEXT_VARIANTS.map((v) => (
            <Button key={v} text={v} variant={v} disabled />
          ))}
        </Row>
        <Row label="shadow">
          <Button text="Filled + shadow" shadow />
          <Button text="Success + shadow" color="success" shadow rounded="full" />
        </Row>
      </Section>

      <Section title="9. Gradient buttons" note="No extra dependency on web / React Native 0.79+">
        <Row>
          <Button type="gradient" text="Get Pro" colors={['#7c3aed', '#db2777']} />
          <Button type="gradient" text="Sunset" colors={['#f97316', '#facc15']} rounded="full" renderRightIcon={Arrow} />
          <Button type="gradient" text="Ocean" colors={['#0ea5e9', '#22c55e']} angle={135} size="lg" rounded="xl" />
          <Button type="gradient" accessibilityLabel="Like" colors={['#ec4899', '#f43f5e']} renderLeftIcon={Heart} />
          <Button type="gradient" text="Loading" colors={['#7c3aed', '#db2777']} loading />
        </Row>
      </Section>

      <Section title="10. Social login" note="Brand colours; light and dark versions">
        <View style={{ gap: 10, maxWidth: 360 }}>
          {PROVIDERS.map((p) => (
            <Button type="social" key={p} provider={p} fullWidth size="lg" onPress={() => setLog(`Sign in with ${p}`)} />
          ))}
        </View>
      </Section>

      <Section title="11. Dropdown and split buttons" note="Menus close on selection, outside click or Esc">
        <Row>
          <Button type="dropdown" text="Actions" items={menuItems} />
          <Button type="dropdown" text="Options" variant="outlined" items={menuItems} menuAlign="end" />
          <Button type="split" text="Save" onPress={() => setLog('Save')} items={[
            { label: 'Save as draft', onPress: () => setLog('Save as draft') },
            { label: 'Save and close', onPress: () => setLog('Save and close') },
          ]} />
          <Button type="split" text="Merge" variant="outlined" color="success" rounded="full" onPress={() => setLog('Merge')} items={[
            { label: 'Squash and merge', onPress: () => setLog('Squash and merge') },
            { label: 'Rebase and merge', onPress: () => setLog('Rebase and merge') },
          ]} />
        </Row>
        <Log message={log} />
      </Section>

      <Section title="12. Hold to confirm" note="Press and hold; release early to cancel">
        <Row>
          <Button type="hold" text="Hold to delete" onConfirm={() => setLog('Deleted (held)')} renderLeftIcon={Trash} />
          <Button type="hold" text="Hold to reset" variant="outlined" color="warning" holdDuration={2500} onConfirm={() => setLog('Reset (held)')} />
          <Button type="hold" text="Hold to send" variant="tonal" color="primary" rounded="full" confirmedText="Sent!" onConfirm={() => setLog('Sent (held)')} />
        </Row>
        <Log message={log} />
      </Section>

      <Section title="12b. Download button" note="Hover: colour change, arrow slides in, tooltip. Mobile: long-press for the tooltip.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 140, alignItems: 'center', paddingVertical: 36, paddingLeft: 8 }}>
          <Button type="download" accentColor="#965eff" onPress={() => setLog('Download started')} />
          <Button type="download" color="success" tooltip="Save file" size="md" />
          <Button type="download" color="danger" tooltip="Export PDF" tooltipPlacement="top" />
          <Button type="download" tooltip="Share" tooltipPlacement="bottom" icon={Share} backgroundColor="#0f172a" />
        </View>
        <Log message={log} />
      </Section>

      <Section title="12c. Back to top" note="Hover (press on mobile): stretches into a pill, arrow slides out, label rises in">
        <Row>
          <Button type="back-to-top" accentColor="#b5a0ff" />
          <Button type="back-to-top" color="success" text="Scroll up" size="md" />
          <Button type="back-to-top" accentColor="#E2B65E" text="Top ↑" ring={false} />
          <Button type="back-to-top" color="danger" text="Next chapter" icon={Arrow} onPress={() => setLog('Next chapter')} />
        </Row>
        <Log message={log} />
      </Section>

      <Section title="12d. Glow button" note="Hover: fills, letters spread, glow. Press: pushes down, glow collapses.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, alignItems: 'center', paddingVertical: 12 }}>
          <Button type="glow" text="Button" accentColor="#5d18dc" onPress={() => setLog('Glow button pressed')} />
          <Button type="glow" text="Get started" color="success" />
          <Button type="glow" text="Subscribe" size="sm" color="danger" />
          <Button type="glow" text="Join PingGo" size="lg" accentColor="#E2B65E" />
        </View>
        <Log message={log} />
      </Section>

      <Section title="12e. Send button" note="Hover (press on mobile): label slides out, the plane turns, centres and floats">
        <Row>
          <Button type="send" accentColor="#4169e1" onPress={() => setLog('Message sent')} />
          <Button type="send" text="Send message" color="success" size="sm" />
          <Button type="send" text="Submit" color="dark" size="lg" rounded="full" />
          <Button type="send" text="Share" accentColor="#E2B65E" icon={Share} />
        </Row>
        <Log message={log} />
      </Section>

      <Section title="13. Toggle buttons">
        <Row>
          <Button type="toggle" text={liked ? 'Liked' : 'Like'} selected={liked} onChange={setLiked} color="danger" renderLeftIcon={Heart} />
          <Button type="toggle" text="Follow" rounded="full" />
          {['Vegan', 'Halal', 'Spicy'].map((chip) => (
            <Button type="toggle" key={chip} text={chip} size="sm" rounded="full" color="success" selectedVariant="tonal" />
          ))}
        </Row>
      </Section>

      <Section title="14. Button groups (segmented)">
        <ButtonGroup
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />
      </Section>

      <Section title="15. Floating action buttons">
        <View style={{ height: 180, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.background }}>
          <Button type="fab" icon={Plus} accessibilityLabel="Add" placement="bottom-right" />
          <Button type="fab" icon={Pencil} text="Compose" placement="bottom-left" color="dark" />
          <Button type="fab" icon={Heart} accessibilityLabel="Like" placement="top-right" size="md" color="danger" variant="tonal" />
          <Button type="fab" icon={Star} accessibilityLabel="Star" placement="top-left" size="sm" rounded="lg" color="warning" />
        </View>
      </Section>

      <Section title="16. Delete buttons" note="Click: bin opens, label flies in, button disappears">
        <Row>
          <Button type="delete" />
          <Button type="delete" variant="outlined" text="Remove" />
          <Button type="delete" size="lg" rounded="full" text="Delete all" />
        </Row>
        <View style={{ gap: 8, maxWidth: 420 }}>
          {files.map((file) => (
            <View
              key={file}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 12,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: theme.borderRadius.md,
              }}
            >
              <Text style={{ color: theme.colors.text }}>{file}</Text>
              <Button type="delete" size="sm" variant="outlined" onDelete={() => setFiles((f) => f.filter((x) => x !== file))} />
            </View>
          ))}
          {files.length < INITIAL_FILES.length && (
            <Button text="Reset list" variant="text" onPress={() => setFiles(INITIAL_FILES)} />
          )}
        </View>
      </Section>

      <Section title="17. Animated (scale on press)">
        <Row>
          <Button text="Press me" animation="scale" />
          <Button text="Pill" animation="scale" rounded="full" variant="tonal" />
          <Button animation="scale" accessibilityLabel="Like" renderLeftIcon={Heart} color="danger" />
        </Row>
      </Section>
    </View>
  );
};

const App = () => {
  const [mode, setMode] = useState<'light' | 'dark' | 'system'>('light');
  const [brand, setBrand] = useState('Default');
  return (
    <ThemeProvider mode={mode} theme={BRANDS[brand]}>
      <Gallery mode={mode} setMode={setMode} brand={brand} setBrand={setBrand} />
    </ThemeProvider>
  );
};

// Reuse the root across hot reloads instead of calling createRoot twice on the same element.
const container = document.getElementById('root')! as HTMLElement & { __root?: ReturnType<typeof createRoot> };
container.__root ??= createRoot(container);
container.__root.render(<App />);
