import { BellRing, Mail, Send } from 'lucide-react';
import Image from 'next/image';

const STEPS = [
  {
    icon: Mail,
    title: 'Connect your inbox',
    body: 'So I can answer meeting requests, file what matters and send your daily digest.',
    logos: ['gmail', 'googlecalendar', 'googledrive'],
  },
  {
    icon: BellRing,
    title: 'Turn on alerts',
    body: "So I can reach you when I need a decision, even when you're not here.",
    logos: [],
  },
  {
    icon: Send,
    title: 'Hand over your first job',
    body: 'Anything from "compare these suppliers" to "review my pull request". I say where the result will be.',
    logos: [],
  },
] as const;

/** First-run guide (flows.md §11): what to do next, in order, until the first results land. */
export function GettingStarted() {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {STEPS.map((step, index) => (
        <li
          key={step.title}
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="flex items-center justify-between">
            <span className="flex size-8 items-center justify-center rounded-lg bg-secondary">
              <step.icon className="size-4" />
            </span>
            <span className="font-mono text-[11px] text-text-3">0{index + 1}</span>
          </div>
          <div className="space-y-1">
            <p className="text-[14px] font-medium">{step.title}</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
          {step.logos.length > 0 && (
            <div className="mt-auto flex gap-1.5">
              {step.logos.map((logo) => (
                <Image key={logo} src={`/logos/${logo}.svg`} alt="" width={18} height={18} />
              ))}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
