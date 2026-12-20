import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as TabsPrimitive from "@rn-primitives/tabs";
import { View } from "react-native";

export type SectionTabOption<TKey extends string> = {
  key: TKey;
  label: string;
  /** Badge value. Undefined shows no badge and never disables; 0 shows 0 and disables. */
  count?: number;
};

type SectionTabsProps<TKey extends string> = {
  options: SectionTabOption<TKey>[];
  selected: TKey;
  onSelect: (key: TKey) => void;
  /** Outer spacing overrides (merged after the default mb-5 mx-2). */
  className?: string;
};

/**
 * Segmented tab switcher shared by Manage Songs and Users.
 *
 * Styling rule (crash prevention): NO class may be applied conditionally that
 * SETS a CSS variable (e.g. shadow-* sets --tw-shadow-*). The inactive tab
 * mounts without one, so gaining it after the first render makes
 * react-native-css-interop print its dev upgrade warning — which
 * JSON-stringifies the component props and can throw on React Navigation's
 * throwing context getters ("Couldn't find a navigation context"). Classes
 * that only REFERENCE theme variables (bg-card, text-foreground, …) are safe
 * to toggle: referencing never triggers the upgrade path.
 */
function SectionTabs<TKey extends string>({
  options,
  selected,
  onSelect,
  className,
}: SectionTabsProps<TKey>) {
  return (
    <TabsPrimitive.Root value={selected} onValueChange={(val) => onSelect(val as TKey)}>
      <TabsPrimitive.List className={cn("mb-5 mx-2 flex-row items-center gap-2 rounded-xl border border-white/5 bg-white/[0.04] p-1.5", className)}>
        {options.map((option) => {
          const isActive = option.key === selected;
          const isDisabled = option.count === 0;

          return (
            <TabsPrimitive.Trigger
              key={option.key}
              value={option.key}
              disabled={isDisabled}
              className={cn(
                "min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-[14px] px-3 py-2.5 transition-colors",
                isActive && "bg-card",
                isDisabled && "opacity-45"
              )}
            >
              <Text
                className={cn(
                  "text-xs font-heading-medium text-muted-foreground",
                  isActive && "text-foreground",
                  isDisabled && "text-muted-foreground/70"
                )}
              >
                {option.label}
              </Text>
              {option.count === undefined ? null : (
                <View
                  className={cn(
                    "h-6 min-w-6 items-center justify-center rounded-full bg-white/10 px-1.5",
                    isActive && "bg-primary",
                    isDisabled && "bg-white/[0.06]"
                  )}
                >
                  <Text
                    className={cn(
                      "text-[10px] font-heading-medium text-muted-foreground",
                      isActive && "text-primary-foreground",
                      isDisabled && "text-muted-foreground/70"
                    )}
                  >
                    {option.count}
                  </Text>
                </View>
              )}
            </TabsPrimitive.Trigger>
          );
        })}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}

export default SectionTabs;
