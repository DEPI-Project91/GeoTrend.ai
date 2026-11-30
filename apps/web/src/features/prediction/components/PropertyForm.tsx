import { type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FLAG_KEYS,
  FLAG_LABELS,
  SIZE_MAX,
  SIZE_MIN,
  cityOptions,
  compoundOptions,
  compoundSubArea,
  regionOptions,
  subAreaOptions,
  toPredictionInput,
  type FlagKey,
  type PredictionDraft,
  type PredictionInput,
} from "@/features/prediction/schema";
import type { ModelOptions } from "@/features/prediction/types";

export const RARE_NOTE = "Rare or new compound, treated as other.";
const FIELD_CLASS =
  "h-11 rounded-lg border border-slate-300 bg-white focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";

export interface PropertyFormProps {
  options: ModelOptions;
  draft: PredictionDraft;
  onChange: (draft: PredictionDraft) => void;
  onSubmit: (input: PredictionInput) => void | Promise<void>;
  loading?: boolean;
  submitLabel?: string;
  footerHint?: ReactNode;
  children?: ReactNode;
}

export function PropertyForm({
  options,
  draft,
  onChange,
  onSubmit,
  loading = false,
  submitLabel = "Estimate price",
  footerHint = "Gradient boosting · 80% interval",
  children,
}: PropertyFormProps) {
  const knownCompound = draft.compound
    ? compoundSubArea(options, draft.region, draft.city, draft.compound)
    : undefined;
  const showRareNote = Boolean(draft.compound && knownCompound === null);

  function updateNumber(key: "sizeSqm" | "bedrooms" | "bathrooms", value: string) {
    onChange({ ...draft, [key]: value });
  }

  function updateFlag(key: FlagKey, value: boolean) {
    onChange({ ...draft, flags: { ...draft.flags, [key]: value } });
  }

  function changeRegion(region: string) {
    const cities = cityOptions(options, region);
    const city = cities.includes(draft.city) ? draft.city : cities[0] ?? "";
    onChange({
      ...draft,
      region,
      city,
      subArea: subAreaOptions(options, region, city)[0] ?? "",
      compound: "",
    });
  }

  function changeCity(city: string) {
    onChange({ ...draft, city, subArea: subAreaOptions(options, draft.region, city)[0] ?? "" });
  }

  function changeCompound(compound: string) {
    const mapped = compoundSubArea(options, draft.region, draft.city, compound);
    onChange({ ...draft, compound, ...(mapped ? { subArea: mapped } : {}) });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(toPredictionInput(draft));
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border bg-white p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="prediction-type">Type</Label>
          <Select value={draft.type} onValueChange={(type) => onChange({ ...draft, type })} disabled={loading}>
            <SelectTrigger id="prediction-type" className={FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.types.map((type) => (
                <SelectItem key={type} value={type}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-payment">Payment method</Label>
          <Select
            value={draft.paymentMethod}
            onValueChange={(paymentMethod) => onChange({ ...draft, paymentMethod })}
            disabled={loading}
          >
            <SelectTrigger id="prediction-payment" className={FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.pay.map((pay) => (
                <SelectItem key={pay} value={pay}>{pay}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-region">Region</Label>
          <Select value={draft.region} onValueChange={changeRegion} disabled={loading}>
            <SelectTrigger id="prediction-region" className={FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {regionOptions(options).map((region) => (
                <SelectItem key={region} value={region}>{region}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-city">City</Label>
          <Select value={draft.city} onValueChange={changeCity} disabled={loading}>
            <SelectTrigger id="prediction-city" className={FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cityOptions(options, draft.region).map((city) => (
                <SelectItem key={city} value={city}>{city}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-sub-area">Sub area</Label>
          <Select
            value={draft.subArea}
            onValueChange={(subArea) => onChange({ ...draft, subArea })}
            disabled={loading}
          >
            <SelectTrigger id="prediction-sub-area" className={FIELD_CLASS}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {subAreaOptions(options, draft.region, draft.city).map((subArea) => (
                <SelectItem key={subArea} value={subArea}>{subArea}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-compound">Compound</Label>
          <Input
            id="prediction-compound"
            list="compound-options"
            autoComplete="off"
            placeholder="Search or type a compound"
            disabled={loading}
            value={draft.compound}
            onChange={(event) => changeCompound(event.target.value)}
            className={FIELD_CLASS}
          />
          <datalist id="compound-options">
            {compoundOptions(options, draft.region, draft.city).map((compound) => (
              <option key={compound} value={compound} />
            ))}
          </datalist>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prediction-size">Size (sqm)</Label>
          <Input
            id="prediction-size"
            type="number"
            inputMode="decimal"
            min={SIZE_MIN}
            max={SIZE_MAX}
            step="any"
            required
            disabled={loading}
            value={String(draft.sizeSqm)}
            onChange={(event) => updateNumber("sizeSqm", event.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        <div className="grid gap-5 sm:col-span-2 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="prediction-bedrooms">Bedrooms</Label>
            <Input
              id="prediction-bedrooms"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              required
              disabled={loading}
              value={String(draft.bedrooms)}
              onChange={(event) => updateNumber("bedrooms", event.target.value)}
              className={FIELD_CLASS}
            />
            <p className="text-xs text-muted-foreground">0 = studio</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="prediction-bathrooms">Bathrooms</Label>
            <Input
              id="prediction-bathrooms"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              disabled={loading}
              value={String(draft.bathrooms)}
              onChange={(event) => updateNumber("bathrooms", event.target.value)}
              className={FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      <fieldset disabled={loading} className="mt-6 border-t pt-6">
        <legend className="text-sm font-semibold">Property features</legend>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {FLAG_KEYS.map((key) => (
            <label key={key} className="flex min-h-9 items-center gap-2.5 text-sm">
              <Checkbox
                id={`flag-${key}`}
                checked={draft.flags[key]}
                onCheckedChange={(checked) => updateFlag(key, checked === true)}
              />
              {FLAG_LABELS[key]}
            </label>
          ))}
        </div>
      </fieldset>

      {showRareNote ? <p className="mt-4 text-xs text-amber-700">{RARE_NOTE}</p> : null}
      {children}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{footerHint}</p>
        <Button type="submit" className="h-11 w-full rounded-lg sm:w-auto" disabled={loading}>
          {loading ? "Estimating…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function PropertyFormSkeleton() {
  return (
    <div className="rounded-xl border bg-white p-6" aria-busy="true">
      <Skeleton className="h-6 w-40" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
