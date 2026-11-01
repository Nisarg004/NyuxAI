"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SECTORS } from "@/lib/sectors";
import { formatSectorList } from "@/lib/countdown";
import { setPaused, updatePreferences } from "@/app/dashboard/actions";

const DEPTH_OPTIONS = [
  { value: "brief", label: "Brief", hint: "One sentence per story, for a quick scan." },
  { value: "standard", label: "Standard", hint: "A short summary of each story." },
] as const;

// Readers who chose the retired "deep" option read and edit as standard.
const visibleDepth = (depth: string) => (depth === "deep" ? "standard" : depth);

const DAY_OPTIONS = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays" },
] as const;

const chip = (selected: boolean) =>
  `rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
    selected ? "border-dawn bg-dawn font-medium text-night" : "border-line text-haze hover:border-haze hover:text-star"
  }`;

// A visually-hidden radio inside a chip label: native keyboard and form semantics,
// styled through `has-[:checked]` and an aurora ring on focus.
function RadioChips({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm text-haze">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${chip(value === option.value)}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PreferencesCard(props: {
  sectors: string[];
  deliveryHour: number;
  deliveryMinute: number;
  timezone: string;
  deliveryDays: string;
  depth: string;
  roleTitle: string | null;
  keywords: string[];
  isActive: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [sectors, setSectors] = useState(props.sectors);
  const [depth, setDepth] = useState(visibleDepth(props.depth));
  const [deliveryDays, setDeliveryDays] = useState(props.deliveryDays);
  const [pausePending, startPause] = useTransition();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const currentTime = `${pad(props.deliveryHour)}:${pad(props.deliveryMinute)}`;
  const depthLabel = DEPTH_OPTIONS.find((d) => d.value === visibleDepth(props.depth))?.label ?? "Standard";
  const daysLabel = props.deliveryDays === "weekdays" ? "weekdays" : "every day";

  const toggleSector = (sector: string) => {
    setSectors((prev) => (prev.includes(sector) ? prev.filter((s) => s !== sector) : [...prev, sector]));
  };

  const resetForm = () => {
    setSectors(props.sectors);
    setDepth(visibleDepth(props.depth));
    setDeliveryDays(props.deliveryDays);
  };

  const togglePause = () =>
    startPause(async () => {
      try {
        await setPaused(props.isActive);
        toast.success(props.isActive ? "Paused. No briefs until you resume." : "Resumed. Your next brief is scheduled.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn’t update delivery");
      }
    });

  if (!editing) {
    return (
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-star">Your brief</h2>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)} className="rounded-full px-3 text-aurora hover:text-star">
            Edit
          </Button>
        </div>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div>
            <dt className="text-haze">Topics</dt>
            <dd className="mt-0.5 text-star">{formatSectorList(SECTORS.filter((s) => props.sectors.includes(s)))}</dd>
          </div>
          <div>
            <dt className="text-haze">Written for</dt>
            <dd className="mt-0.5 text-star">{props.roleTitle ?? "Any reader (the shared edition for each topic)"}</dd>
          </div>
          {props.keywords.length > 0 ? (
            <div>
              <dt className="text-haze">Keywords</dt>
              <dd className="mt-0.5 text-star">{props.keywords.join(", ")}</dd>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-x-6 gap-y-2.5">
            <div>
              <dt className="text-haze">Arrives at</dt>
              <dd className="mt-0.5 text-star">
                {currentTime} your time, {daysLabel}
              </dd>
            </div>
            <div>
              <dt className="text-haze">Depth</dt>
              <dd className="mt-0.5 text-star">{depthLabel}</dd>
            </div>
          </div>
        </dl>
        {props.isActive ? null : (
          <p className="mt-4 rounded-2xl border border-dawn/30 bg-dawn/10 px-3.5 py-2.5 text-sm leading-[1.5] text-dawn">
            Paused: no briefs are being sent. Resume to pick up from your next delivery time.
          </p>
        )}
        <div className="mt-4 border-t border-line pt-4">
          <Button
            type="button"
            variant={props.isActive ? "outline" : "default"}
            size="sm"
            onClick={togglePause}
            disabled={pausePending}
            className="h-9 px-4"
          >
            {props.isActive ? "Pause briefs" : "Resume briefs"}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form
      action={async (formData) => {
        try {
          await updatePreferences(formData);
          setEditing(false);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Couldn’t save your settings");
        }
      }}
      className="space-y-5"
    >
      <h2 className="font-display text-lg font-semibold text-star">Edit your brief</h2>
      <fieldset>
        <legend className="text-sm text-haze">Topics</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {SECTORS.map((sector) => {
            const selected = sectors.includes(sector);
            return (
              <button
                key={sector}
                type="button"
                onClick={() => toggleSector(sector)}
                aria-pressed={selected}
                className={chip(selected)}
              >
                {sector}
              </button>
            );
          })}
        </div>
        {sectors.length === 0 ? <p className="mt-2 text-sm text-alarm">Pick at least one topic.</p> : null}
      </fieldset>
      {sectors.map((s) => (
        <input key={s} type="hidden" name="sectors" value={s} />
      ))}

      <div className="space-y-1.5">
        <Label htmlFor="pref-role" className="text-haze">Your role</Label>
        <Input
          id="pref-role"
          name="roleTitle"
          type="text"
          maxLength={120}
          defaultValue={props.roleTitle ?? ""}
          placeholder="e.g. Product manager at a fintech"
          aria-describedby="pref-role-hint"
        />
        <p id="pref-role-hint" className="text-xs leading-[1.5] text-haze">
          With a role, each story explains why it matters to your job. Leave it empty for the shared edition.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="pref-keywords" className="text-haze">Keywords</Label>
        <Input
          id="pref-keywords"
          name="keywords"
          type="text"
          defaultValue={props.keywords.join(", ")}
          placeholder="e.g. AI chips, interest rates"
          aria-describedby="pref-keywords-hint"
        />
        <p id="pref-keywords-hint" className="text-xs leading-[1.5] text-haze">
          Separate with commas, up to 10. They steer which stories are picked for a role-tuned brief.
        </p>
      </div>

      <RadioChips name="depth" legend="Depth" options={DEPTH_OPTIONS} value={depth} onChange={setDepth} />
      <p className="-mt-3 text-xs leading-[1.5] text-haze">{DEPTH_OPTIONS.find((d) => d.value === depth)?.hint}</p>

      <RadioChips name="deliveryDays" legend="Delivery days" options={DAY_OPTIONS} value={deliveryDays} onChange={setDeliveryDays} />

      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-1">
        <div className="space-y-1.5">
          <Label htmlFor="pref-time" className="text-haze">Delivery time</Label>
          <Input id="pref-time" name="time" type="time" defaultValue={currentTime} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pref-timezone" className="text-haze">Timezone</Label>
          <Input id="pref-timezone" name="timezone" type="text" defaultValue={props.timezone} required />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={sectors.length === 0}>
          Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            resetForm();
            setEditing(false);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
