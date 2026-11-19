import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpIcon, CaretDownIcon } from "@phosphor-icons/react";
import type { AssistantAnswer } from "@myntup/api-types";
import { Badge, Button, Card, cn, Meter, Notice, PageHeader, Table, TBody, Td, Th, THead, Tr } from "@myntup/ui";
import { formatNumber } from "@myntup/ui/format";
import { api, isApiError } from "@/api/client";
import { useAccess } from "@/entitlements/useAccess";
import { sessionQueryKey, useSession } from "@/session/SessionProvider";

const SUGGESTIONS = [
  "What sold best last month?",
  "Which items need restocking?",
  "Which cities bring in the most sales?",
  "How much of this week’s sales was cash on delivery?",
  "Who are my best repeat customers?",
];

/**
 * Plain-English questions about the store's own data. Every answer shows what
 * it was based on and how it was calculated: owners must be able to trust it,
 * and a confident wrong number is worse than no number.
 */
export function AskPage() {
  const session = useSession();
  const access = useAccess();
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState<AssistantAnswer[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const latestRef = useRef<HTMLDivElement>(null);

  const usage = session.access.limits.ai_questions;
  const outOfQuestions = usage ? usage.max !== null && usage.used >= usage.max : false;

  const ask = useMutation({
    mutationFn: (q: string) => api<AssistantAnswer>("/assistant/ask", { method: "POST", body: { question: q } }),
    onSuccess: (answer) => {
      setAnswers((prev) => [answer, ...prev]);
      setQuestion("");
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    },
  });

  useEffect(() => {
    if (answers.length) latestRef.current?.focus();
  }, [answers.length]);

  const submit = (q: string) => {
    const text = q.trim();
    if (text.length < 3 || ask.isPending) return;
    ask.mutate(text);
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(question);
  };

  return (
    <>
      <PageHeader
        title="Ask myntup"
        description="Questions about your own store’s sales, stock and customers. Answers come from your data only, with the working shown."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid min-w-0 content-start gap-5">
          <Card>
            <form onSubmit={onSubmit} className="p-4">
              <label htmlFor="question" className="sr-only">
                Your question
              </label>
              <textarea
                id="question"
                ref={inputRef}
                rows={2}
                maxLength={500}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  // isComposing: Hindi/Tamil keyboards use Enter to pick a word, not to send.
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit(question);
                  }
                }}
                placeholder="e.g. What sold best in Bengaluru last month?"
                disabled={outOfQuestions || !access.can("assistant.use")}
                className="w-full resize-none bg-transparent text-[15px] text-ink placeholder:text-muted focus-visible:outline-none"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-[12px] text-muted">Enter to ask · Shift + Enter for a new line</span>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={question.trim().length < 3 || ask.isPending || outOfQuestions}
                  icon={<ArrowUpIcon size={14} weight="bold" />}
                >
                  {ask.isPending ? "Working it out…" : "Ask"}
                </Button>
              </div>
            </form>
            {answers.length === 0 && !ask.isPending ? (
              <div className="flex flex-wrap gap-2 border-t border-sand px-4 py-3.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setQuestion(s);
                      submit(s);
                    }}
                    disabled={outOfQuestions}
                    className="rounded-md border border-sand-strong bg-card px-3 py-1.5 text-[13px] text-ink transition-colors hover:border-walnut hover:bg-linen"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </Card>

          {ask.isError ? (
            <Notice tone={isApiError(ask.error, "limit_reached") ? "warn" : "bad"}>
              {isApiError(ask.error, "limit_reached")
                ? "You’ve used all of this month’s questions. They reset on the 1st."
                : ask.error.message}
            </Notice>
          ) : null}

          {ask.isPending ? (
            <Card aria-busy>
              <div className="grid gap-2.5 p-5" role="status">
                <span className="sr-only">Working out the answer…</span>
                <div className="rounded h-3.5 w-3/4 animate-pulse bg-linen" />
                <div className="rounded h-3.5 w-1/2 animate-pulse bg-linen" />
              </div>
            </Card>
          ) : null}

          {answers.map((a, i) => (
            <AnswerCard key={a.id} answer={a} ref={i === 0 ? latestRef : undefined} />
          ))}
        </div>

        <aside className="grid content-start gap-4">
          {usage ? (
            <Card>
              <div className="grid gap-3 p-5">
                <Meter label="Questions this month" used={usage.used} max={usage.max} />
                <p className="text-[12.5px] text-muted">Resets on the 1st. Questions that can’t be answered still count.</p>
              </div>
            </Card>
          ) : null}
          <div className="px-1 text-[12.5px] leading-relaxed text-muted">
            <p className="font-semibold text-ink">What it can answer today</p>
            <p className="mt-1">
              Sales and best sellers for a period, city or category; cash on delivery; stock that needs restocking; repeat
              customers.
            </p>
            <p className="mt-3">It only reads your store’s data. It can’t change orders, prices or stock.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

function AnswerCard({ answer, ref }: { answer: AssistantAnswer; ref?: Ref<HTMLDivElement> }) {
  const [showWorking, setShowWorking] = useState(false);
  return (
    <Card>
      <div ref={ref} tabIndex={-1} className="grid gap-4 p-5 outline-none" aria-live="polite">
        <p className="text-[13px] font-semibold text-muted">{answer.question}</p>
        <p className="font-display text-[18px] leading-snug font-medium text-ink">{answer.answer}</p>

        {answer.scope.length ? (
          <div className="flex flex-wrap gap-1.5">
            {answer.scope.map((s) => (
              <Badge key={s}>{s}</Badge>
            ))}
          </div>
        ) : null}
        {answer.caveats.map((c) => (
          <Notice key={c} tone="warn">
            {c}
          </Notice>
        ))}

        {answer.table ? (
          <div className="overflow-hidden rounded-md border border-sand">
            <Table>
              <THead>
                <tr>
                  {answer.table.columns.map((c, i) => (
                    <Th key={c} align={i > 0 && typeof answer.table!.rows[0]?.[i] === "number" ? "right" : "left"}>
                      {c}
                    </Th>
                  ))}
                </tr>
              </THead>
              <TBody>
                {answer.table.rows.map((row, r) => (
                  <Tr key={r}>
                    {row.map((cell, c) => (
                      <Td
                        key={c}
                        align={typeof cell === "number" ? "right" : "left"}
                        className={c === 0 ? "font-medium text-ink" : "text-ink"}
                      >
                        {typeof cell === "number" ? formatNumber(cell, { decimals: 1 }) : cell}
                      </Td>
                    ))}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        ) : null}

        <div className="border-t border-sand pt-3">
          <button
            type="button"
            aria-expanded={showWorking}
            onClick={() => setShowWorking((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-walnut hover:underline"
          >
            How this was worked out
            <CaretDownIcon size={14} className={cn("transition-transform", showWorking && "rotate-180")} />
          </button>
          {showWorking ? (
            <div className="mt-3 grid gap-3">
              <p className="text-[13.5px] text-ink">{answer.explanation}</p>
              {answer.query ? (
                <pre className="overflow-x-auto rounded-md bg-linen p-3 font-mono text-[12px] leading-relaxed text-ink">
                  {answer.query}
                </pre>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
