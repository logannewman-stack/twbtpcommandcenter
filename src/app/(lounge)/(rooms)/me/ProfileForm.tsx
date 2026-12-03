"use client";

import { useActionState, useEffect } from "react";
import { toast } from "@/components/Toaster";
import { saveProfile, type FormState } from "@/app/actions/profile";

type Opt = { value: string; label: string };
type Profile = Record<string, string | number | boolean | string[] | null>;

function Text({ name, label, hint, p, long, placeholder }: { name: string; label: string; hint?: string; p: Profile; long?: boolean; placeholder?: string }) {
  const v = (p[name] as string | number | null) ?? "";
  return (
    <label className="field">
      <span>{label}</span>
      {hint && <small>{hint}</small>}
      {long ? <textarea name={name} defaultValue={String(v)} placeholder={placeholder} /> : <input type="text" name={name} defaultValue={String(v)} placeholder={placeholder} />}
    </label>
  );
}

function Select({ name, label, hint, options, p }: { name: string; label: string; hint?: string; options: Opt[]; p: Profile }) {
  return (
    <label className="field">
      <span>{label}</span>
      {hint && <small>{hint}</small>}
      <select name={name} defaultValue={String(p[name] ?? "")}>
        <option value="">Choose one</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ProfileForm({
  profile,
  options,
  readOnly,
}: {
  profile: Profile;
  options: { states: Opt[]; months: Opt[]; candies: Opt[]; enneagram: Opt[]; love: Opt[]; themes: string[] };
  readOnly?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfile, {});
  const themes = (profile.why_dentistry_themes as string[] | null) ?? [];
  useEffect(() => {
    if (state.ok) toast("Saved. Thank you for letting us know you.");
  }, [state]);
  return (
    <form action={action} className="stack">
      <fieldset className="card stack-sm profile-part" id="part-basics" disabled={readOnly}>
        <legend className="label" style={{ float: "left", width: "100%" }}>
          Part one
        </legend>
        <h2 className="card-title" style={{ clear: "both" }}>
          The basics
        </h2>
        <div className="form-grid form-grid-2">
          <Text name="city" label="Where do you live?" hint="City" p={profile} />
          <Select name="state" label="State" options={options.states} p={profile} />
          <Text name="practice" label="Your practice" hint="Name and city" p={profile} />
          <div className="field">
            <span className="field-label" id="bday-label">
              Your birthday
            </span>
            <small>Month and day. The year is up to you.</small>
            <div className="row" style={{ flexWrap: "nowrap" }} role="group" aria-labelledby="bday-label">
              <select name="birthday_month" aria-label="Birthday month" defaultValue={String(profile.birthday_month ?? "")}>
                <option value="">Month</option>
                {options.months.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <input type="number" name="birthday_day" aria-label="Birthday day" min={1} max={31} placeholder="Day" defaultValue={String(profile.birthday_day ?? "")} style={{ maxWidth: 90 }} />
              <input type="number" name="birthday_year" aria-label="Birthday year, optional" min={1930} max={2010} placeholder="Year" defaultValue={String(profile.birthday_year ?? "")} style={{ maxWidth: 110 }} />
            </div>
          </div>
          <label className="field">
            <span>Years in dentistry</span>
            <input type="number" name="years_in_dentistry" min={0} max={70} defaultValue={String(profile.years_in_dentistry ?? "")} />
          </label>
          <label className="field">
            <span>How many kids?</span>
            <input type="number" name="kids_count" min={0} max={20} defaultValue={String(profile.kids_count ?? "")} />
          </label>
          <Text name="kids_names" label="Their names" hint="And ages, if you'd like" p={profile} />
          <Text name="pets" label="Pets" hint="Names, please" p={profile} />
        </div>
      </fieldset>

      <fieldset className="card stack-sm profile-part" id="part-fun" disabled={readOnly}>
        <legend className="label" style={{ float: "left", width: "100%" }}>
          Part two
        </legend>
        <h2 className="card-title" style={{ clear: "both" }}>
          The fun stuff
        </h2>
        <div className="form-grid form-grid-2">
          <Select name="candy" label="Favorite candy" options={options.candies} p={profile} />
          <Text name="favorite_color" label="Favorite color" p={profile} />
          <Text name="favorite_movie" label="Favorite movie" p={profile} />
          <Text name="coffee_order" label="Your coffee order" p={profile} />
          <Text name="song" label="A song that gets you going" p={profile} />
          <Text name="vacation_spot" label="Your favorite vacation spot" p={profile} />
          <Text name="perfect_saturday" label="Your perfect Saturday" p={profile} long />
          <Text name="surprising_fact" label="Something people would be surprised to learn about you" p={profile} long />
        </div>
      </fieldset>

      <fieldset className="card stack-sm profile-part" id="part-wired" disabled={readOnly}>
        <legend className="label" style={{ float: "left", width: "100%" }}>
          Part three
        </legend>
        <h2 className="card-title" style={{ clear: "both" }}>
          How you&apos;re wired
        </h2>
        <div className="form-grid form-grid-2">
          <Select name="enneagram" label="Enneagram, if you know it" options={options.enneagram} p={profile} />
          <Text name="human_design" label="Human Design type, if you know it" hint="Your birth date, time and place will tell you" p={profile} />
          <Select name="love_language" label="Love language" options={options.love} p={profile} />
          <Text name="recharge" label="How you recharge" p={profile} />
        </div>
      </fieldset>

      <fieldset className="card stack-sm profile-part" id="part-heart" disabled={readOnly}>
        <legend className="label" style={{ float: "left", width: "100%" }}>
          Part four
        </legend>
        <h2 className="card-title" style={{ clear: "both" }}>
          The heart of it
        </h2>
        <div className="form-grid">
          <fieldset className="field">
            <legend className="field-label">Why did you choose dentistry?</legend>
            <small>Tap any that fit, then say more if you like.</small>
            <div className="chips" style={{ margin: "6px 0" }}>
              {options.themes.map((t) => (
                <label key={t} className="check" style={{ padding: "4px 12px 4px 0", minHeight: 44 }}>
                  <input type="checkbox" name="why_dentistry_themes" value={t} defaultChecked={themes.includes(t)} />
                  <span>{t}</span>
                </label>
              ))}
            </div>
            <textarea name="why_dentistry" defaultValue={String(profile.why_dentistry ?? "")} aria-label="Why did you choose dentistry, in your words" />
          </fieldset>
          <div className="field">
            <label className="field-label" htmlFor="hardest_part">
              What&apos;s the hardest part about being a woman who owns a practice?
            </label>
            <textarea id="hardest_part" name="hardest_part" defaultValue={String(profile.hardest_part ?? "")} />
            <label className="check">
              <input type="checkbox" name="hardest_part_anonymous" defaultChecked={profile.hardest_part_anonymous !== false} />
              <span>Share this one without my name</span>
            </label>
          </div>
          <div className="form-grid form-grid-2">
            <Text name="ask_me_about" label="Ask me about" hint="What could you help another owner with?" placeholder="Hiring, hygiene, insurance, marketing…" p={profile} />
            <Text name="book_that_changed" label="A book that changed you" p={profile} />
            <Text name="best_advice" label="The best advice you've been given" p={profile} long />
            <Text name="hope_this_year" label="What do you hope this year gives you?" p={profile} long />
          </div>
        </div>
      </fieldset>

      {!readOnly && (
        <div className="save-bar">
          <span className="small">
            {state.error ? (
              <span role="alert">{state.error}</span>
            ) : (
              "Answer what you like. Everything saves together."
            )}
          </span>
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save my answers"}
          </button>
        </div>
      )}
    </form>
  );
}
