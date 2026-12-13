import { View } from 'react-native';
import { withAlpha } from '../theme/color';
import type { ButtonIconRenderProps } from '../components/BaseButton/BaseButton';

/** Downward chevron drawn from a rotated bordered square (no icon dependency). */
export const ChevronDown = ({ color, size }: ButtonIconRenderProps) => {
  const arm = size * 0.42;
  const stroke = Math.max(1.5, size * 0.11);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: arm,
          height: arm,
          marginTop: -arm * 0.45,
          borderRightWidth: stroke,
          borderBottomWidth: stroke,
          borderColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
};

/** Arrow pointing down, drawn from a rounded shaft and a rotated corner. */
export const ArrowDown = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(2, size * 0.16);
  const head = size * 0.55;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View style={{ width: stroke, height: size * 0.85, borderRadius: stroke, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute',
          bottom: stroke * 0.35,
          width: head,
          height: head,
          borderRightWidth: stroke,
          borderBottomWidth: stroke,
          borderColor: color,
          borderBottomRightRadius: stroke / 2,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
};

/** Arrow pointing up (the down arrow, turned over). */
export const ArrowUp = (props: ButtonIconRenderProps) => (
  <View style={{ transform: [{ rotate: '180deg' }] }}>
    <ArrowDown {...props} />
  </View>
);

/** Magnifying glass: a ring and a rotated handle. */
export const SearchIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.12);
  const ring = size * 0.62;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ position: 'absolute', top: 0, left: 0, width: ring, height: ring, borderRadius: ring / 2, borderWidth: stroke, borderColor: color }}
      />
      <View
        style={{
          position: 'absolute',
          width: stroke,
          height: size * 0.36,
          borderRadius: stroke,
          backgroundColor: color,
          left: ring * 0.86,
          top: ring * 0.72,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
};

/** Eye outline with a pupil; `crossed` adds a slash (for "hidden"). */
export const EyeIcon = ({ color, size, crossed = false }: ButtonIconRenderProps & { crossed?: boolean }) => {
  const stroke = Math.max(1.5, size * 0.1);
  const pupil = size * 0.3;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size,
          height: size * 0.62,
          borderRadius: size,
          borderWidth: stroke,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: pupil, height: pupil, borderRadius: pupil / 2, backgroundColor: color }} />
      </View>
      {crossed && (
        <View
          style={{
            position: 'absolute',
            width: stroke,
            height: size * 1.05,
            borderRadius: stroke,
            backgroundColor: color,
            transform: [{ rotate: '-45deg' }],
          }}
        />
      )}
    </View>
  );
};

/** Small filled circle with a cross, for "clear". */
export const ClearIcon = ({ color, size }: ButtonIconRenderProps) => {
  const bar = size * 0.5;
  const stroke = Math.max(1.5, size * 0.1);
  const cross = { position: 'absolute' as const, width: stroke, height: bar, borderRadius: stroke, backgroundColor: '#ffffff' };
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={[cross, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[cross, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
};

/** Paper plane pointing right, built from two border triangles (the lower one tinted as the fold). */
export const PaperPlane = ({ color, size }: ButtonIconRenderProps) => {
  const half = size * 0.42;
  return (
    <View style={{ width: size, height: half * 2, justifyContent: 'center' }}>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: size,
          borderTopWidth: half,
          borderLeftColor: color,
          borderTopColor: 'transparent',
        }}
      />
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: size,
          borderBottomWidth: half,
          borderLeftColor: withAlpha(color, 0.6),
          borderBottomColor: 'transparent',
        }}
      />
    </View>
  );
};

/** Circle outline with a plus, for "attach" / "add". `fill` tints the inside of the circle. */
export const AttachIcon = ({ color, size, fill = 'transparent' }: ButtonIconRenderProps & { fill?: string }) => {
  const stroke = Math.max(1.5, size * 0.07);
  const bar = size * 0.54;
  const plus = { position: 'absolute' as const, borderRadius: stroke, backgroundColor: color };
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: stroke,
        borderColor: color,
        backgroundColor: fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={[plus, { width: stroke * 1.25, height: bar }]} />
      <View style={[plus, { width: bar, height: stroke * 1.25 }]} />
    </View>
  );
};

/** Microphone: a capsule on a U-shaped stand. */
export const MicIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.1);
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View style={{ width: size * 0.36, height: size * 0.56, borderRadius: size * 0.18, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute',
          top: size * 0.3,
          width: size * 0.64,
          height: size * 0.42,
          borderWidth: stroke,
          borderTopWidth: 0,
          borderColor: color,
          borderBottomLeftRadius: size * 0.32,
          borderBottomRightRadius: size * 0.32,
        }}
      />
      <View style={{ position: 'absolute', bottom: 0, width: stroke, height: size * 0.2, backgroundColor: color }} />
    </View>
  );
};

/** Envelope: a rounded outline with a V flap. */
export const MailIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.09);
  const w = size;
  const h = size * 0.74;
  const flap = w * 0.56;
  // Each flap line is centred on its half and rotated about its middle (no transformOrigin needed).
  const line = { position: 'absolute' as const, top: h * 0.2, width: flap, height: stroke, borderRadius: stroke, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w, height: h, borderWidth: stroke, borderColor: color, borderRadius: stroke * 1.5, overflow: 'hidden' }}>
        <View style={[line, { left: w * 0.27 - flap / 2, transform: [{ rotate: '33deg' }] }]} />
        <View style={[line, { left: w * 0.73 - flap / 2 - stroke * 2, transform: [{ rotate: '-33deg' }] }]} />
      </View>
    </View>
  );
};

/** Plain plus sign. */
export const PlusIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.1);
  const bar = { position: 'absolute' as const, borderRadius: stroke, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[bar, { width: stroke, height: size * 0.62 }]} />
      <View style={[bar, { width: size * 0.62, height: stroke }]} />
    </View>
  );
};

/** Camera: rounded body, lens and a small top bump. */
export const CameraIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.09);
  const lens = size * 0.3;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{ position: 'absolute', top: size * 0.14, width: size * 0.34, height: size * 0.16, borderWidth: stroke, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: stroke, borderTopRightRadius: stroke }}
      />
      <View
        style={{ marginTop: size * 0.1, width: size * 0.9, height: size * 0.62, borderWidth: stroke, borderColor: color, borderRadius: size * 0.16, alignItems: 'center', justifyContent: 'center' }}
      >
        <View style={{ width: lens, height: lens, borderRadius: lens / 2, borderWidth: stroke, borderColor: color }} />
      </View>
    </View>
  );
};

/** Picture: frame, sun and a slope. */
export const ImageIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.09);
  const sun = size * 0.18;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size * 0.8, height: size * 0.8, borderWidth: stroke, borderColor: color, borderRadius: size * 0.12, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: size * 0.12, left: size * 0.12, width: sun, height: sun, borderRadius: sun / 2, borderWidth: stroke, borderColor: color }} />
        <View
          style={{ position: 'absolute', bottom: size * 0.16, left: size * 0.1, width: size * 0.8, height: stroke, backgroundColor: color, transform: [{ rotate: '-40deg' }] }}
        />
      </View>
    </View>
  );
};

/** Folder with a tab. */
export const FolderIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.09);
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', paddingHorizontal: size * 0.06 }}>
      <View style={{ width: size * 0.36, height: size * 0.12, borderWidth: stroke, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: stroke * 1.5, borderTopRightRadius: stroke * 1.5 }} />
      <View style={{ height: size * 0.56, borderWidth: stroke, borderColor: color, borderRadius: stroke * 1.5, borderTopLeftRadius: 0 }} />
    </View>
  );
};

/** Audio waveform: five rounded bars of different heights. */
export const WaveformIcon = ({ color, size }: ButtonIconRenderProps) => {
  const stroke = Math.max(1.5, size * 0.09);
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
      {[0.16, 0.42, 0.68, 0.42, 0.16].map((h, i) => (
        <View key={i} style={{ width: stroke, height: size * h, borderRadius: stroke, backgroundColor: color }} />
      ))}
    </View>
  );
};
