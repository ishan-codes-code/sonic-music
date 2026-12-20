import { cn } from '@/lib/utils';
import { THEME } from '@/lib/theme';
import { Platform, TextInput } from 'react-native';

// Amber accent shared with the app's switches, icons and primary buttons.
const ACCENT_AMBER = '#fbbf24';

function Input({ className, ...props }: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      // The border is the affordance: kill Android's default underline
      // (black-on-black in dark mode). Amber selection/cursor + a visible
      // placeholder. Props spread last so callers can still override each.
      underlineColorAndroid="transparent"
      selectionColor={ACCENT_AMBER}
      cursorColor={ACCENT_AMBER}
      placeholderTextColor={THEME.dark.mutedForeground}
      className={cn(
        'border-input text-foreground flex h-10 w-full min-w-0 flex-row items-center rounded-md border px-3 py-1 text-base leading-5 shadow-sm shadow-black/5 sm:h-9',
        props.editable === false &&
        cn(
          'opacity-50',
          Platform.select({ web: 'disabled:pointer-events-none disabled:cursor-not-allowed' })
        ),
        Platform.select({
          web: cn(
            'placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground outline-none transition-[color,box-shadow] md:text-sm',
            'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
            'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive'
          ),
          native: 'placeholder:text-muted-foreground/50',
        }),
        className
      )}
      {...props}
    />
  );
}

export { Input };
