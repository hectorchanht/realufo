// Pick which AI model writes the answer (Ask, discussion starter). A provider that
// needs a key asks for it here; the key stays in this browser (lib/askAi.ts). The models
// are the ones that provider offers now; when it cannot say, its own words show here.
import { Button, IconButton, Selector, TextInput } from "@astryxdesign/core";
import { RotateCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ASK_PROVIDERS, modelLabel, providerOf } from "../../../worker/lib/askModels";
import { useAskModels } from "../api/queries";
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
  const list = useAskModels(ai);
  const models = list.data?.models ?? [];
  const listed = models.some((m) => m.id === ai.model);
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
        {!needsAskKey(ai) && (
          <Selector
            label="Model"
            isLabelHidden
            size="sm"
            options={models.map((m) => ({ value: m.id, label: m.label }))}
            value={listed ? ai.model : undefined}
            placeholder={ai.model ? modelLabel(ai) : "Choose a model"}
            isLoading={list.isFetching}
            isDisabled={!models.length}
            hasSearch={models.length > 10}
            searchPlaceholder="Find a model"
            onChange={(v) => pickAskModel(ai.provider, v)}
            containerClassName="min-w-0 flex-1 sm:max-w-[200px]"
          />
        )}
      </AstryxScope>
      {list.error && !list.isFetching && (
        <div role="alert" className="mt-1.5 flex items-center gap-2 px-0.5 text-[12px] leading-snug text-ink">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">No model list. {list.error.message}</span>
          <AstryxScope className="flex-none">
            <IconButton label="Retry" tooltip="Retry" variant="secondary" size="sm" onClick={() => list.refetch()} icon={<RotateCw size={16} strokeWidth={1.75} aria-hidden="true" />} />
          </AstryxScope>
        </div>
      )}
      {list.data && ai.model && !listed && (
        <p role="alert" className="mt-1.5 px-0.5 text-[12px] leading-snug text-ink [overflow-wrap:anywhere]">
          {provider.label} no longer offers {modelLabel(ai)}. Choose another model.
        </p>
      )}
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
