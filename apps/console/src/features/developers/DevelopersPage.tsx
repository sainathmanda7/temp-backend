import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DeviceMobileIcon, GlobeSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import type { ApiKey, ApiScope, CreatedApiKey, DevelopersOverview, KeyEnvironment, Storefront } from "@myntup/api-types";
import {
  Badge,
  BlockSkeleton,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  CodeValue,
  Dialog,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  Segmented,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@myntup/ui";
import { formatNumber, formatRelative } from "@myntup/ui/format";
import { api, path } from "@/api/client";
import { useAccess } from "@/entitlements/useAccess";

const DEV_KEY = ["developers"] as const;

export function DevelopersPage() {
  const access = useAccess();
  const { data, error, refetch } = useQuery({
    queryKey: DEV_KEY,
    queryFn: ({ signal }) => api<DevelopersOverview>("/developers", { signal }),
  });

  return (
    <>
      <PageHeader
        title="Developers"
        description="How your website and app connect to myntup. Publishable keys are safe in browser code; secret keys belong only on servers."
      />
      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : !data ? (
        <div className="grid gap-5">
          <BlockSkeleton className="h-64" />
          <BlockSkeleton className="h-48" />
        </div>
      ) : (
        <div className="grid gap-5">
          <Card>
            <CardHeader
              title="Storefronts"
              description="Each website or app that sells for you has its own key, so one can be switched off without touching the others."
            />
            <CardBody className="grid gap-3">
              {data.storefronts.map((s) => (
                <StorefrontRow key={s.id} storefront={s} />
              ))}
            </CardBody>
          </Card>

          {access.can("api_keys.manage") ? <ApiKeys keys={data.apiKeys} canWrite={access.canWrite} /> : null}

          <Webhooks overview={data} />
        </div>
      )}
    </>
  );
}

function StorefrontRow({ storefront: s }: { storefront: Storefront }) {
  const Icon = s.kind === "web" ? GlobeSimpleIcon : DeviceMobileIcon;
  return (
    <div className="grid gap-4 rounded-md border border-sand p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="flex min-w-0 gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-linen text-walnut">
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-ink">{s.name}</span>
            <Badge tone={s.environment === "live" ? "ok" : "neutral"}>{s.environment === "live" ? "Live" : "Test"}</Badge>
          </div>
          <div className="truncate text-[13px] text-muted">{s.domain}</div>
          <div className="mt-1 text-[12.5px] text-muted tabular">
            {formatNumber(s.requests24h)} requests in 24 h{s.lastRequestAt ? ` · last ${formatRelative(s.lastRequestAt)}` : ""}
          </div>
        </div>
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <CodeValue value={s.publishableKey} />
        <p className="text-[12.5px] text-muted">
          {s.kind === "mobile_app"
            ? "Apps aren’t limited by website address; shopper sign-in protects their data."
            : `Only accepted from: ${s.allowedOrigins.join(", ")}`}
        </p>
      </div>
    </div>
  );
}

const SCOPES: { value: ApiScope; label: string }[] = [
  { value: "orders:read", label: "Read orders" },
  { value: "orders:write", label: "Update orders (pack, ship)" },
  { value: "catalog:read", label: "Read products" },
  { value: "catalog:write", label: "Edit products and prices" },
  { value: "inventory:write", label: "Change stock counts" },
  { value: "customers:read", label: "Read customers" },
];

function ApiKeys({ keys, canWrite }: { keys: ApiKey[]; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => api<void>(path`/api-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRevoking(null);
      void queryClient.invalidateQueries({ queryKey: DEV_KEY });
    },
  });

  return (
    <Card>
      <CardHeader
        title="Secret keys"
        description="For your own servers and tools, like accounting sync or a barcode scanner. Each key can do only what you tick."
        action={
          canWrite ? (
            <Button size="sm" icon={<PlusIcon size={14} />} onClick={() => setOpen(true)}>
              New key
            </Button>
          ) : null
        }
      />
      <CardBody className="px-0 pb-0">
        {keys.length === 0 ? (
          <p className="px-5 pb-5 text-[13.5px] text-muted">No secret keys yet.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Name</Th>
                <Th>Key</Th>
                <Th>Can</Th>
                <Th>Last used</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {keys.map((k) => (
                <Tr key={k.id}>
                  <Td className="font-medium text-ink">{k.name}</Td>
                  <Td className="font-mono text-[12px] whitespace-nowrap text-muted">{k.prefix}…</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((s) => (
                        <Badge key={s}>{s}</Badge>
                      ))}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{k.lastUsedAt ? formatRelative(k.lastUsedAt) : "Never"}</Td>
                  <Td align="right">
                    {canWrite ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-bad"
                        onClick={() => {
                          revoke.reset();
                          setRevoking(k);
                        }}
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>
      <CreateKeyDialog open={open} onOpenChange={setOpen} />
      <Dialog
        open={revoking !== null}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke “${revoking?.name ?? ""}”?`}
        description="Anything using this key stops working immediately. This can’t be undone; you can create a new key."
        footer={
          <>
            <Button onClick={() => setRevoking(null)}>Keep key</Button>
            <Button variant="primary" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>
              {revoke.isPending ? "Revoking…" : "Revoke key"}
            </Button>
          </>
        }
      >
        {revoke.isError ? <Notice tone="bad">{revoke.error.message}</Notice> : null}
      </Dialog>
    </Card>
  );
}

function CreateKeyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<ApiScope[]>(["orders:read"]);
  const [environment, setEnvironment] = useState<KeyEnvironment>("live");
  const create = useMutation({
    mutationFn: () => api<CreatedApiKey>("/api-keys", { method: "POST", body: { name, scopes, environment } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: DEV_KEY }),
  });

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      // Forget the secret as soon as the dialog closes.
      create.reset();
      setName("");
      setScopes(["orders:read"]);
      setEnvironment("live");
    }
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  if (create.data) {
    return (
      <Dialog
        open={open}
        onOpenChange={close}
        title="Copy your secret key now"
        description="For your security we only show it once. Store it in your server’s settings, never in website or app code."
        footer={
          <Button variant="primary" onClick={() => close(false)}>
            I’ve saved it
          </Button>
        }
      >
        <CodeValue value={create.data.secret} />
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={close} title="New secret key">
      <form id="new-key" onSubmit={onSubmit} className="grid gap-4">
        <Field label="Name" htmlFor="key-name" hint="So you remember what uses it, e.g. “Tally sync”.">
          <Input id="key-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus />
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold text-ink">What it can do</legend>
          {SCOPES.map((s) => (
            <Checkbox
              key={s.value}
              label={s.label}
              checked={scopes.includes(s.value)}
              onChange={(e) => setScopes((prev) => (e.target.checked ? [...prev, s.value] : prev.filter((x) => x !== s.value)))}
            />
          ))}
        </fieldset>
        <div className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-ink">Data</span>
          <Segmented
            label="Key environment"
            value={environment}
            onChange={setEnvironment}
            options={[
              { value: "live", label: "Live orders" },
              { value: "test", label: "Test orders only" },
            ]}
          />
        </div>
        {create.isError ? <Notice tone="bad">{create.error.message}</Notice> : null}
        <div className="flex justify-end gap-2">
          <Button onClick={() => close(false)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!name.trim() || scopes.length === 0 || create.isPending}>
            {create.isPending ? "Creating…" : "Create key"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Webhooks({ overview }: { overview: DevelopersOverview }) {
  const access = useAccess();
  const state = access.feature("webhooks");
  if (state.kind === "hidden" || (state.kind === "available" && !overview.webhooks)) return null;
  return (
    <Card>
      <CardHeader
        title="Webhooks"
        description="We call these addresses when something happens, so your other tools stay up to date."
        action={state.kind === "locked" && state.plan ? <Badge tone="brand">{state.plan.name} plan</Badge> : null}
      />
      <CardBody>
        {state.kind === "locked" ? (
          <p className="text-[13.5px] text-muted">
            Webhooks come with the {state.plan?.name ?? "next"} plan.{" "}
            {access.can("settings.billing")
              ? "You can ask to switch from Plan & billing."
              : "Ask the store owner to turn them on."}
          </p>
        ) : (
          <ul className="grid gap-3">
            {overview.webhooks!.map((w) => (
              <li key={w.id} className="grid gap-2 rounded-md border border-sand p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 truncate font-mono text-[12.5px] text-ink">{w.url}</code>
                  <Badge tone={w.status === "active" ? "ok" : "bad"}>{w.status === "active" ? "Working" : "Failing"}</Badge>
                </div>
                <div className="flex flex-wrap gap-1">
                  {w.events.map((e) => (
                    <Badge key={e}>{e}</Badge>
                  ))}
                </div>
                <p className="text-[12.5px] text-muted">
                  {w.lastDeliveryAt ? `Last sent ${formatRelative(w.lastDeliveryAt)}` : "Not sent yet"}
                  {w.lastStatusCode ? ` · your server answered ${w.lastStatusCode}` : ""}
                  {w.status === "failing" ? ". We retry for 24 hours, then pause it." : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
