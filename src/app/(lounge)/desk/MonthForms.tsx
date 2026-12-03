"use client";

import { postMonthNote, saveMonth } from "@/app/actions/desk";
import { DeskForm, MonthPicker } from "./DeskForm";

export type DeskMonth = {
  month: number;
  label: string;
  leah_note: string;
  session_local: string; // YYYY-MM-DDTHH:MM in Central time
  session_minutes: number;
  join_link: string;
  replay_link: string;
  theme: string;
  theme_title: string;
  one_line: string;
  book: string;
  book_author: string;
  bonus_book: string;
  pages: string; // "Title | 19" per line
};

export function MonthNoteForm({ months, current }: { months: DeskMonth[]; current: number }) {
  return (
    <DeskForm action={postMonthNote} submit="Post my note">
      <MonthPicker
        months={months}
        initial={current}
        render={(m) => (
          <label className="field">
            <span>Your note</span>
            <small>It sits on the Welcome page all month. A few warm lines is plenty.</small>
            <textarea name="note" rows={5} maxLength={1500} defaultValue={months.find((x) => x.month === m)?.leah_note ?? ""} />
          </label>
        )}
      />
    </DeskForm>
  );
}

export function SessionForm({ months, current }: { months: DeskMonth[]; current: number }) {
  return (
    <DeskForm action={saveMonth} submit="Save this month">
      <MonthPicker
        months={months}
        initial={current}
        render={(m) => {
          const d = months.find((x) => x.month === m)!;
          return (
            <>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span>Date and start time (Central)</span>
                  <input type="datetime-local" name="session_local" defaultValue={d.session_local} required />
                </label>
                <label className="field">
                  <span>Length in minutes</span>
                  <input type="number" name="session_minutes" min={15} max={600} defaultValue={d.session_minutes} />
                </label>
              </div>
              <label className="field">
                <span>Join link for this session</span>
                <small>Leave it empty to use the recurring link below.</small>
                <input type="url" name="join_link" defaultValue={d.join_link} placeholder="https://zoom.us/j/…" />
              </label>
              <label className="field">
                <span>Replay link</span>
                <small>After the session, paste the recording link. It shows on that month&apos;s tile and on Welcome.</small>
                <input type="url" name="replay_link" defaultValue={d.replay_link} placeholder="https://zoom.us/rec/…" />
              </label>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span>Theme</span>
                  <input type="text" name="theme" defaultValue={d.theme} maxLength={80} />
                </label>
                <label className="field">
                  <span>Session title</span>
                  <input type="text" name="theme_title" defaultValue={d.theme_title} maxLength={160} />
                </label>
              </div>
              <label className="field">
                <span>One line for the Welcome page</span>
                <input type="text" name="one_line" defaultValue={d.one_line} maxLength={400} />
              </label>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span>Book Club book</span>
                  <input type="text" name="book" defaultValue={d.book} maxLength={160} />
                </label>
                <label className="field">
                  <span>Author</span>
                  <input type="text" name="book_author" defaultValue={d.book_author} maxLength={160} />
                </label>
              </div>
              <label className="field">
                <span>Bonus read</span>
                <input type="text" name="bonus_book" defaultValue={d.bonus_book} maxLength={200} />
              </label>
              <label className="field">
                <span>Blueprint pages</span>
                <small>One per line: the page title, a bar, then the page number. For example: The Energy Equation | 19</small>
                <textarea name="blueprint_pages" rows={4} defaultValue={d.pages} />
              </label>
            </>
          );
        }}
      />
    </DeskForm>
  );
}
