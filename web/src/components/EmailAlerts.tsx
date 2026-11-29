// Email alert signup (double opt-in via Resend).
import { Button, TextInput } from "@astryxdesign/core";
import { Bell } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client";
import AstryxScope from "./AstryxScope";

export default function EmailAlerts() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || state === "sending") return;
    setState("sending");
    try {
      const r = await api.post<{ ok: boolean; sent: boolean; already?: boolean }>("/api/email/subscribe", { email: email.trim() });
      if (r.already) {
        setMsg("This email is already subscribed.");
      } else if (r.sent) {
        setMsg("Check your inbox — click the confirm link to start getting alerts.");
      } else {
        setMsg("Saved, but the confirm email failed to send. Try again later.");
      }
      setState("sent");
    } catch {
      setState("error");
      setMsg("Could not subscribe — check the email and try again.");
    }
  }

  return (
    <section aria-labelledby="email-alerts" className="mb-6">
      <h2 id="email-alerts" className="mb-1 font-mono text-[11px] font-semibold tracking-[.4px] text-faint">
        EMAIL ALERTS
      </h2>
      <p className="mb-2 text-[13px] text-dim">One declassified case file every week, plus an alert when new files land. No spam, unsubscribe anytime.</p>
      {state === "sent" ? (
        <p className="rounded-lg border border-line p-3 text-[13px] text-ink">{msg}</p>
      ) : (
        <AstryxScope>
          <form onSubmit={submit} className="flex items-start gap-2">
            <TextInput
              label="Email for alerts"
              isLabelHidden
              type="email"
              isRequired
              value={email}
              onChange={(v) => setEmail(v)}
              placeholder="you@example.com"
              containerClassName="min-w-0 flex-1"
            />
            <Button
              type="submit"
              label="ALERT ME"
              variant="primary"
              isLoading={state === "sending"}
              icon={<Bell size={14} strokeWidth={2.25} aria-hidden="true" />}
            />
          </form>
        </AstryxScope>
      )}
      {state === "error" && <p className="mt-1 text-[12px] text-red">{msg}</p>}
    </section>
  );
}
