import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CaretUpDownIcon, SignOutIcon } from "@phosphor-icons/react";
import type { Session } from "@myntup/api-types";
import {
  Avatar,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@myntup/ui";
import { api } from "@/api/client";
import { sessionQueryKey, useSession } from "@/session/SessionProvider";
import { USE_MOCKS } from "@/config";

const DEMO_PLANS = [
  { id: "starter", name: "Starter" },
  { id: "growth", name: "Growth" },
  { id: "pro", name: "Pro" },
];
const DEMO_ROLES = [
  { key: "owner", name: "Owner" },
  { key: "manager", name: "Manager" },
  { key: "packer", name: "Packer" },
  { key: "accountant", name: "Accountant" },
  { key: "support", name: "Support" },
];

export function AccountMenu() {
  const session = useSession();
  const queryClient = useQueryClient();
  const demo = useMutation({
    mutationFn: (body: { planId?: string; roleKey?: string }) => api<Session>("/demo", { method: "POST", body }),
    onSuccess: async (next) => {
      queryClient.setQueryData(sessionQueryKey, next);
      // Reset, not just invalidate: cached rows from the old role (e.g. unmasked phone numbers)
      // must not be shown, even for a moment, to the new one.
      await queryClient.resetQueries({ predicate: (q) => q.queryKey[0] !== "session" });
    },
  });

  return (
    <Menu>
      <MenuTrigger className="flex w-full items-center gap-2.5 rounded-md p-2 text-left hover:bg-sand/50">
        <Avatar name={session.user.name} size={32} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13.5px] font-semibold text-ink">{session.user.name}</span>
          <span className="block truncate text-[12px] text-muted">
            {session.role.name}
            {USE_MOCKS ? ` · ${session.access.plan.name} plan` : ""}
          </span>
        </span>
        <CaretUpDownIcon size={16} className="text-muted" />
      </MenuTrigger>
      <MenuContent align="start" className="w-64">
        <MenuLabel>{session.user.email}</MenuLabel>
        {USE_MOCKS ? (
          <>
            <MenuSeparator />
            <MenuLabel>Sample store: plan</MenuLabel>
            <MenuRadioGroup value={session.access.plan.id} onValueChange={(planId) => demo.mutate({ planId })}>
              {DEMO_PLANS.map((p) => (
                <MenuRadioItem key={p.id} value={p.id}>
                  {p.name}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
            <MenuSeparator />
            <MenuLabel>Sample store: your role</MenuLabel>
            <MenuRadioGroup value={session.role.key} onValueChange={(roleKey) => demo.mutate({ roleKey })}>
              {DEMO_ROLES.map((r) => (
                <MenuRadioItem key={r.key} value={r.key}>
                  {r.name}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </>
        ) : null}
        <MenuSeparator />
        <MenuItem disabled={USE_MOCKS}>
          <SignOutIcon size={16} /> Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
