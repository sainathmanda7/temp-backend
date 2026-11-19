import type { ReactNode } from "react";
import { Dialog as RDialog, DropdownMenu } from "radix-ui";
import { XIcon } from "@phosphor-icons/react";
import { cn } from "./cn";

/* ------------------------------ Menu ------------------------------ */

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({
  children,
  align = "end",
  className,
}: {
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={6}
        className={cn("z-50 min-w-52 rounded-lg border border-sand bg-card p-1 shadow-pop", className)}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export function MenuItem({
  children,
  onSelect,
  disabled,
  tone,
}: {
  children: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13.5px] outline-none select-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-linen",
        tone === "danger" ? "text-bad" : "text-ink",
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Label className="px-2.5 pt-2 pb-1 text-[11.5px] font-semibold tracking-wide text-muted">
      {children}
    </DropdownMenu.Label>
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-sand" />;
}

export const MenuRadioGroup = DropdownMenu.RadioGroup;

export function MenuRadioItem({ value, children }: { value: string; children: ReactNode }) {
  return (
    <DropdownMenu.RadioItem
      value={value}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] text-ink outline-none select-none data-[highlighted]:bg-linen"
    >
      {children}
      <DropdownMenu.ItemIndicator className="text-walnut">●</DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}

/* ----------------------------- Dialog ----------------------------- */

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <RDialog.Content
          className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100%-32px)] w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border border-sand bg-card p-6 shadow-pop"
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <RDialog.Title className="font-display text-[19px] font-semibold text-ink">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="mt-1 text-[13.5px] text-muted">{description}</RDialog.Description>
              ) : null}
            </div>
            <RDialog.Close className="rounded-md p-1 text-muted hover:bg-linen hover:text-ink" aria-label="Close">
              <XIcon size={18} />
            </RDialog.Close>
          </div>
          {children}
          {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/* --------------------------- Side drawer -------------------------- */

export function Drawer({
  open,
  onOpenChange,
  label,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <RDialog.Content
          aria-describedby={undefined}
          // After navigating from the menu, focus belongs on the new page (AppLayout moves it there).
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto bg-paper shadow-pop"
        >
          <RDialog.Title className="sr-only">{label}</RDialog.Title>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
