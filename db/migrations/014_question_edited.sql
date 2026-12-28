-- Leah can post or reword only the week's question from her Desk. That is hers to keep, and it says
-- nothing about the week's note, so it has its own mark: loading a corrected file still brings in
-- the rest of that week, and leaves her question alone.
alter table weekly_questions
  add column if not exists question_edited_at timestamptz;

-- A week with a mark and no note yet was only ever a question she posted.
update weekly_questions
   set question_edited_at = edited_at, edited_at = null
 where edited_at is not null and title is null and question_edited_at is null;
