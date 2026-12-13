import { BackToTopButton, type BackToTopButtonProps } from '../BackToTopButton/BackToTopButton';
import { BaseButton, type BaseButtonProps } from '../BaseButton/BaseButton';
import { DeleteButton, type DeleteButtonProps } from '../DeleteButton/DeleteButton';
import { DownloadButton, type DownloadButtonProps } from '../DownloadButton/DownloadButton';
import { DropdownButton, type DropdownButtonProps } from '../DropdownButton/DropdownButton';
import { Fab, type FabProps } from '../Fab/Fab';
import { GlowButton, type GlowButtonProps } from '../GlowButton/GlowButton';
import { GradientButton, type GradientButtonProps } from '../GradientButton/GradientButton';
import { HoldToConfirmButton, type HoldToConfirmButtonProps } from '../HoldToConfirmButton/HoldToConfirmButton';
import { SendButton, type SendButtonProps } from '../SendButton/SendButton';
import { SocialButton, type SocialButtonProps } from '../SocialButton/SocialButton';
import { SplitButton, type SplitButtonProps } from '../SplitButton/SplitButton';
import { ToggleButton, type ToggleButtonProps } from '../ToggleButton/ToggleButton';

/**
 * Every button in the library, picked with `type`. Each type has its own props, so the editor
 * only suggests (and TypeScript only accepts) the ones that apply.
 */
export type ButtonProps =
  | ({ type?: 'default' } & BaseButtonProps)
  | ({ type: 'toggle' } & ToggleButtonProps)
  | ({ type: 'fab' } & FabProps)
  | ({ type: 'gradient' } & GradientButtonProps)
  | ({ type: 'social' } & SocialButtonProps)
  | ({ type: 'dropdown' } & DropdownButtonProps)
  | ({ type: 'split' } & SplitButtonProps)
  | ({ type: 'hold' } & HoldToConfirmButtonProps)
  | ({ type: 'delete' } & DeleteButtonProps)
  | ({ type: 'download' } & DownloadButtonProps)
  | ({ type: 'back-to-top' } & BackToTopButtonProps)
  | ({ type: 'glow' } & GlowButtonProps)
  | ({ type: 'send' } & SendButtonProps);

export type ButtonType = NonNullable<ButtonProps['type']>;

/**
 * - `default`: the standard button (variants, colours, sizes, icons, badge, loading…)
 * - `toggle`: stays pressed (like, follow, filter chips)
 * - `fab`: floating action button in a corner of its parent
 * - `gradient`: gradient background
 * - `social`: "Continue with Google / Apple / …"
 * - `dropdown`: opens a menu of actions
 * - `split`: main action plus an arrow with more actions
 * - `hold`: press and hold to confirm
 * - `delete`: trash-can animation, then disappears
 * - `download`: round icon button with tooltip
 * - `back-to-top`: round button that stretches into a labelled pill
 * - `glow`: pill that fills, spreads its letters and glows
 * - `send`: paper plane that flies to the centre
 */
export const Button = (props: ButtonProps) => {
  switch (props.type) {
    case 'toggle': {
      const { type: _, ...rest } = props;
      return <ToggleButton {...rest} />;
    }
    case 'fab': {
      const { type: _, ...rest } = props;
      return <Fab {...rest} />;
    }
    case 'gradient': {
      const { type: _, ...rest } = props;
      return <GradientButton {...rest} />;
    }
    case 'social': {
      const { type: _, ...rest } = props;
      return <SocialButton {...rest} />;
    }
    case 'dropdown': {
      const { type: _, ...rest } = props;
      return <DropdownButton {...rest} />;
    }
    case 'split': {
      const { type: _, ...rest } = props;
      return <SplitButton {...rest} />;
    }
    case 'hold': {
      const { type: _, ...rest } = props;
      return <HoldToConfirmButton {...rest} />;
    }
    case 'delete': {
      const { type: _, ...rest } = props;
      return <DeleteButton {...rest} />;
    }
    case 'download': {
      const { type: _, ...rest } = props;
      return <DownloadButton {...rest} />;
    }
    case 'back-to-top': {
      const { type: _, ...rest } = props;
      return <BackToTopButton {...rest} />;
    }
    case 'glow': {
      const { type: _, ...rest } = props;
      return <GlowButton {...rest} />;
    }
    case 'send': {
      const { type: _, ...rest } = props;
      return <SendButton {...rest} />;
    }
    default: {
      const { type: _, ...rest } = props;
      return <BaseButton {...rest} />;
    }
  }
};
