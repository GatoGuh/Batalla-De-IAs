"use client"

import { Select } from "@base-ui/react/select"
import { RiArrowDownSLine, RiCheckLine } from "@remixicon/react"

import {
  PERSONALITIES,
  PERSONALITY_IDS,
  isPersonality,
  type Personality,
} from "@/lib/personalities"

const ITEMS = Object.fromEntries(
  PERSONALITY_IDS.map((id) => [id, PERSONALITIES[id].label])
)

/** Selector de personalidad con el mismo estilo neumórfico que el resto. */
export function PersonalitySelect({
  value,
  onChange,
  disabled,
  color,
  label,
}: {
  value: Personality
  onChange: (value: Personality) => void
  disabled?: boolean
  /** Color de la IA: tiñe el texto y la opción elegida. */
  color: string
  /** Nombre accesible, p. ej. "Personalidad de ChatGPT". */
  label: string
}) {
  return (
    <Select.Root
      items={ITEMS}
      value={value}
      disabled={disabled}
      onValueChange={(v) => {
        if (typeof v === "string" && isPersonality(v)) onChange(v)
      }}
    >
      <Select.Trigger
        aria-label={label}
        className="group flex max-w-full cursor-pointer items-center gap-1 rounded-full py-1 pr-1.5 pl-3 text-[11px] font-bold outline-none neu-raised-sm transition-shadow focus-visible:ring-2 focus-visible:ring-current/40 data-[disabled]:cursor-default data-[disabled]:neu-inset-sm data-[popup-open]:neu-inset-sm"
        style={{ color }}
      >
        <Select.Value className="truncate" />
        <Select.Icon className="flex transition-transform group-data-[popup-open]:rotate-180 group-data-[disabled]:opacity-0">
          <RiArrowDownSLine className="size-3.5" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner
          sideOffset={8}
          alignItemWithTrigger={false}
          className="z-50 outline-none"
        >
          <Select.Popup className="min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-2xl bg-[var(--neu-bg)] p-1.5 text-[var(--neu-text)] neu-raised-sm outline-none transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <Select.List>
              {PERSONALITY_IDS.map((id) => (
                <Select.Item
                  key={id}
                  value={id}
                  className="group flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold outline-none select-none data-[highlighted]:neu-inset-sm"
                >
                  <Select.ItemText
                    className="flex-1 group-data-[selected]:font-bold"
                    style={{ color: id === value ? color : undefined }}
                  >
                    {PERSONALITIES[id].label}
                  </Select.ItemText>
                  <Select.ItemIndicator className="flex" style={{ color }}>
                    <RiCheckLine className="size-3.5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
