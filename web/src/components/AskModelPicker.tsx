// Pick which AI model writes the answer (Ask, discussion starter). A provider that
// needs a key asks for it here; the key stays in this browser (lib/askAi.ts).
import { Button, Selector, TextInput } from "@astryxdesign/core";
import { useState, type FormEvent } from "react";
import { ASK_PROVIDERS, providerOf } from "../../../worker/lib/askModels";
import { needsAskKey, pickAskModel, setAskKey, useAskAi } from "../lib/askAi";
import AstryxScope from "./AstryxScope";

function KeyForm({ id, label, keyUrl }: { id: string; label: string; keyUrl: string }) {
  const [draft, setDraft] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) setAskKey(id, draft);
  }
  return (
    <form onSubmit={submit} className="mt-2">
      <AstryxScope className="flex items-center gap-2">
        <TextInput
          type="password"
          label={`${label} API key`}
          isLabelHidden
          size="sm"
          value={draft}
          onChange={(v) => setDraft(v)}
          placeholder={`${label} API key`}
          autoComplete="off"
          containerClassName="min-w-0 flex-1"
        />
        <Button type="submit" label="Save key" variant="secondary" size="sm" isDisabled={!draft.trim()} />
      </AstryxScope>
      <p className="mt-1.5 px-0.5 text-[11px] leading-snug text-dim">
        Kept in this browser. Each question is sent to {label} and billed to your account.{" "}
        <a href={keyUrl} target="_blank" rel="noopener noreferrer" className="text-signal underline underline-offset-2">
          Get a key
        </a>
      </p>
    </form>
  );
}

export function AskModelPicker({ className = "" }: { className?: string }) {
  const ai = useAskAi();
  const provider = providerOf(ai.provider)!;
  return (
    <div className={className} role="group" aria-label="AI model">
      <AstryxScope className="flex items-center gap-2">
        <Selector
          label="AI provider"
          isLabelHidden
          size="sm"
          options={ASK_PROVIDERS.map((p) => ({ value: p.id, label: p.label }))}
          value={ai.provider}
          onChange={(v) => pickAskModel(v)}
          containerClassName="min-w-0 flex-1 sm:max-w-[200px]"
        />
        <Selector
          label="Model"
          isLabelHidden
          size="sm"
          options={provider.models.map((m) => ({ value: m.id, label: m.label }))}
          value={ai.model}
          onChange={(v) => pickAskModel(ai.provider, v)}
          containerClassName="min-w-0 flex-1 sm:max-w-[200px]"
        />
      </AstryxScope>
      {needsAskKey(ai) && <KeyForm key={provider.id} id={provider.id} label={provider.label} keyUrl={provider.keyUrl!} />}
      {provider.keyUrl && !needsAskKey(ai) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 px-0.5 text-[11px] text-dim">
          Using the {provider.label} key saved in this browser.
          <button type="button" onClick={() => setAskKey(provider.id, "")} className="py-1 text-signal underline underline-offset-2">
            Remove key
          </button>
        </p>
      )}
    </div>
  );
}

export default AskModelPicker;
