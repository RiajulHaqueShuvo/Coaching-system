-- EduPilot database, version 1.
--
-- Many coaching centers share one database. Every business row carries center_id, and
-- row-level security lets a signed-in user see only the centers they belong to, with what
-- their role allows. Money-changing actions (admission, fee collection, SMS credits, voiding
-- a payment) go through the functions at the bottom, which check the rules in one transaction.
--
-- Roles:  owner      everything, including staff and billing
--         admin      everything except staff and billing
--         accountant students, fees, income/expense, SMS (no exams, live classes)
--         teacher    attendance, exams and marks, notices, live classes; reads students;
--                    never sees money

-- ───────────────────────────── Types ─────────────────────────────

create type public.member_role as enum ('owner', 'admin', 'accountant', 'teacher');
create type public.payment_method as enum ('bKash', 'Nagad', 'Cash', 'Bank');
create type public.txn_kind as enum ('income', 'expense');
create type public.attendance_mark as enum ('present', 'late', 'absent');
create type public.plan_id as enum ('basic', 'pro', 'premium');
create type public.billing_cycle as enum ('monthly', 'annual');
create type public.notice_priority as enum ('high', 'normal', 'low');
create type public.live_status as enum ('scheduled', 'live', 'ended');

-- Private helpers live outside the API schema, so they can't be called over the network.
create schema app;

-- Bangladesh time. The database server runs on UTC, so "today" is worked out in Dhaka time;
-- otherwise a fee collected at 1 AM would be dated yesterday.
create function app.local_date(p_at timestamptz) returns date language sql immutable as $$
  select (p_at at time zone 'Asia/Dhaka')::date
$$;
create function app.today() returns date language sql stable as $$ select app.local_date(now()) $$;

-- ───────────────────────────── Centers and staff ─────────────────────────────

create table public.centers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  branch        text not null default '' check (char_length(branch) <= 120),
  phone         text not null default '' check (char_length(phone) <= 20),
  address       text not null default '' check (char_length(address) <= 300),
  fee_due_day   smallint not null default 10 check (fee_due_day between 1 and 28),
  -- Billing fields change only through the payment system (service role), never from the app.
  plan          public.plan_id not null default 'basic',
  billing_cycle public.billing_cycle not null default 'monthly',
  -- A new center gets a 14-day free trial. When paid_until (plus 7 days' grace) passes, the
  -- center can still read and export its data but can't add or change anything until it pays.
  trial         boolean not null default true,
  paid_until    date not null default app.today() + 14,
  sms_balance   integer not null default 0 check (sms_balance >= 0),
  reg_counter   integer not null default 0,
  created_at    timestamptz not null default now()
);

create table public.memberships (
  center_id   uuid not null references public.centers on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  role        public.member_role not null,
  display_name text not null default '' check (char_length(display_name) <= 80),
  notifications_seen_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  primary key (center_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  center_id   uuid not null references public.centers on delete cascade,
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.member_role not null check (role <> 'owner'),
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  invited_by  uuid not null references auth.users,
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

-- The signed-in user's role in a center, or null. SECURITY DEFINER so policies can call it
-- without recursing into the memberships policies.
create function app.role_in(p_center uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m where m.center_id = p_center and m.user_id = auth.uid()
$$;

create function app.has_role(p_center uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.role_in(p_center) = any (p_roles), false)
$$;

create function app.is_member(p_center uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.role_in(p_center) is not null
$$;

-- Whether the center's subscription or trial is current, allowing 7 days' grace.
create function app.subscription_ok(p_center uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.paid_until + 7 >= app.today() from public.centers c where c.id = p_center), false)
$$;

-- May the signed-in user change this center's data? Reading stays allowed after expiry.
create function app.can_write(p_center uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_role(p_center, p_roles) and app.subscription_ok(p_center)
$$;

-- The signed-in user's name at this center, for "received by" on receipts.
create function app.staff_name(p_center uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(m.display_name, ''), 'Staff') from public.memberships m
  where m.user_id = auth.uid() and m.center_id = p_center
$$;

-- Role groups used by the policies below.
create function app.all_roles() returns public.member_role[] language sql immutable as $$ select '{owner,admin,accountant,teacher}'::public.member_role[] $$;
create function app.money_roles() returns public.member_role[] language sql immutable as $$ select '{owner,admin,accountant}'::public.member_role[] $$;
create function app.teaching_roles() returns public.member_role[] language sql immutable as $$ select '{owner,admin,teacher}'::public.member_role[] $$;
create function app.manager_roles() returns public.member_role[] language sql immutable as $$ select '{owner,admin}'::public.member_role[] $$;

-- ───────────────────────────── Students ─────────────────────────────

create table public.students (
  id                uuid primary key default gen_random_uuid(),
  center_id         uuid not null references public.centers on delete cascade,
  reg_id            text not null,
  name              text not null check (char_length(name) between 2 and 120),
  photo_path        text,
  class_name        text not null check (char_length(class_name) <= 60),
  subjects          text[] not null default '{}',
  class_time        text not null default '',
  school            text not null default '',
  date_of_birth     date,
  gender            text not null default 'other' check (gender in ('male', 'female', 'other')),
  religion          text not null default '',
  blood_group       text not null default '',
  phone             text not null default '' check (phone = '' or phone ~ '^01[3-9][0-9]{8}$'),
  whatsapp          text not null default '' check (whatsapp = '' or whatsapp ~ '^01[3-9][0-9]{8}$'),
  present_address   text not null default '',
  permanent_address text not null default '',
  guardian_name     text not null default '',
  admission_date    date not null default app.today(),
  referred_by       text not null default '',
  course            text not null default '',
  course_class      text not null default '',
  active            boolean not null default true,
  attendance_base   smallint check (attendance_base between 0 and 100),
  deleted_at        timestamptz,
  created_by        uuid references auth.users,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (center_id, reg_id),
  -- Lets other tables reference (center_id, id), so a row can only point at a student of its own center.
  unique (center_id, id)
);
create index students_center_class_idx on public.students (center_id, class_name) where deleted_at is null;

-- A student's fees and guardian phone numbers. Kept apart from the rest of the profile so that
-- teachers, who read students for attendance and marks, never see them.
create table public.student_private (
  student_id      uuid primary key,
  center_id       uuid not null,
  admission_fee   integer not null default 0 check (admission_fee >= 0),
  monthly_fee     integer not null default 0 check (monthly_fee >= 0),
  guardian_phone1 text not null default '' check (guardian_phone1 = '' or guardian_phone1 ~ '^01[3-9][0-9]{8}$'),
  guardian_phone2 text not null default '' check (guardian_phone2 = '' or guardian_phone2 ~ '^01[3-9][0-9]{8}$'),
  updated_at      timestamptz not null default now(),
  foreign key (center_id, student_id) references public.students (center_id, id)
);

-- ───────────────────────────── Money ─────────────────────────────

create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  center_id   uuid not null references public.centers on delete cascade,
  ref         text not null,
  kind        public.txn_kind not null,
  title       text not null check (char_length(title) between 1 and 200),
  category    text not null check (char_length(category) between 1 and 60),
  method      public.payment_method not null,
  amount      integer not null check (amount > 0 and amount <= 10000000),
  date        date not null default app.today(),
  student_id  uuid,
  for_month   text check (for_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  txn_id      text check (txn_id ~ '^[A-Z0-9]{8,12}$'),
  created_by  uuid references auth.users default auth.uid(),
  created_by_name text not null default '',
  created_at  timestamptz not null default now(),
  -- Money is never deleted: a mistaken entry is voided (and can be restored), keeping the trail.
  voided_at   timestamptz,
  voided_by   uuid references auth.users,
  void_reason text,
  unique (center_id, ref),
  foreign key (center_id, student_id) references public.students (center_id, id),
  check (for_month is null or student_id is not null),
  check (kind = 'income' or student_id is null)
);
create index transactions_center_date_idx on public.transactions (center_id, date desc);
create index transactions_student_month_idx on public.transactions (center_id, student_id, for_month) where voided_at is null;
-- The same bKash/Nagad payment can't be recorded twice in one center.
create unique index transactions_txn_id_once on public.transactions (center_id, txn_id) where txn_id is not null and voided_at is null;

-- ───────────────────────────── Teaching ─────────────────────────────

create table public.exams (
  id          uuid primary key default gen_random_uuid(),
  center_id   uuid not null references public.centers on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  class_name  text not null,
  subject     text not null,
  date        date not null,
  time        text not null default '',
  total_marks integer not null check (total_marks > 0 and total_marks <= 1000),
  pass_marks  integer not null check (pass_marks >= 0),
  type        text not null default 'Written',
  created_at  timestamptz not null default now(),
  unique (center_id, id),
  check (pass_marks < total_marks)
);

create table public.exam_results (
  center_id  uuid not null,
  exam_id    uuid not null,
  student_id uuid not null,
  marks      integer not null check (marks >= 0),
  primary key (exam_id, student_id),
  foreign key (center_id, exam_id) references public.exams (center_id, id) on delete cascade,
  foreign key (center_id, student_id) references public.students (center_id, id)
);

create table public.attendance (
  center_id  uuid not null,
  date       date not null,
  student_id uuid not null,
  mark       public.attendance_mark not null,
  marked_by  uuid references auth.users default auth.uid(),
  primary key (center_id, date, student_id),
  foreign key (center_id, student_id) references public.students (center_id, id)
);

create table public.notices (
  id         uuid primary key default gen_random_uuid(),
  center_id  uuid not null references public.centers on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  body       text not null check (char_length(body) between 1 and 4000),
  audience   text not null,
  priority   public.notice_priority not null default 'normal',
  pinned     boolean not null default false,
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.live_sessions (
  id           uuid primary key default gen_random_uuid(),
  center_id    uuid not null references public.centers on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  teacher      text not null default '',
  class_name   text not null,
  starts_at    timestamptz not null,
  duration_min integer not null check (duration_min between 15 and 480),
  status       public.live_status not null default 'scheduled',
  attendees    integer not null default 0 check (attendees >= 0),
  capacity     integer not null default 0 check (capacity >= 0),
  record       boolean not null default true,
  started_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.recordings (
  id           uuid primary key default gen_random_uuid(),
  center_id    uuid not null references public.centers on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  teacher      text not null default '',
  class_name   text not null,
  duration_sec integer not null default 0 check (duration_sec >= 0),
  views        integer not null default 0 check (views >= 0),
  date         date not null default app.today(),
  size_mb      integer not null default 0 check (size_mb >= 0),
  published    boolean not null default false,
  storage_path text,
  created_at   timestamptz not null default now()
);

-- ───────────────────────────── SMS and billing ─────────────────────────────

create table public.sms_campaigns (
  id         uuid primary key default gen_random_uuid(),
  center_id  uuid not null references public.centers on delete cascade,
  title      text not null,
  audience   text not null,
  message    text not null check (char_length(message) between 1 and 1000),
  recipients integer not null check (recipients > 0),
  credits    integer not null check (credits > 0),
  -- Phase 3 sends queued messages through the SMS gateway and records the outcome.
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  sent_by    uuid references auth.users,
  sent_at    timestamptz not null default now()
);

create table public.sms_campaign_recipients (
  campaign_id uuid not null references public.sms_campaigns on delete cascade,
  student_id  uuid not null references public.students,
  phone       text not null,
  primary key (campaign_id, student_id)
);

create table public.sms_purchases (
  id         uuid primary key default gen_random_uuid(),
  center_id  uuid not null references public.centers on delete cascade,
  pack       text not null,
  credits    integer not null check (credits > 0),
  amount     integer not null check (amount > 0),
  via        text not null,
  gateway_ref text,
  created_at timestamptz not null default now()
);

create table public.invoices (
  id         uuid primary key default gen_random_uuid(),
  center_id  uuid not null references public.centers on delete cascade,
  ref        text not null,
  date       date not null default app.today(),
  plan       public.plan_id not null,
  cycle      public.billing_cycle not null,
  amount     integer not null check (amount >= 0),
  unique (center_id, ref)
);

-- ───────────────────────────── Audit trail ─────────────────────────────

create table public.audit_log (
  id         bigint generated always as identity primary key,
  center_id  uuid not null,
  table_name text not null,
  row_id     text not null,
  action     text not null,
  actor      uuid,
  at         timestamptz not null default now(),
  old_row    jsonb,
  new_row    jsonb
);
create index audit_log_center_idx on public.audit_log (center_id, at desc);

create function app.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_center uuid := (case when tg_table_name = 'centers' then r ->> 'id' else r ->> 'center_id' end)::uuid;
  v_row_id text := case
    when tg_table_name = 'exam_results' then concat(r ->> 'exam_id', ':', r ->> 'student_id')
    else coalesce(r ->> 'id', r ->> 'student_id', r ->> 'user_id', '') end;
begin
  insert into public.audit_log (center_id, table_name, row_id, action, actor, old_row, new_row)
  values (v_center, tg_table_name, v_row_id, lower(tg_op), auth.uid(),
          -- An invitation's token is a password for joining; it never goes into the log.
          case when tg_op <> 'INSERT' then to_jsonb(old) - 'token' end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - 'token' end);
  return null; -- AFTER trigger: the return value is ignored
end $$;

create trigger audit_students after insert or update or delete on public.students for each row execute function app.audit();
create trigger audit_student_private after insert or update or delete on public.student_private for each row execute function app.audit();
create trigger audit_transactions after insert or update or delete on public.transactions for each row execute function app.audit();
create trigger audit_exam_results after insert or update or delete on public.exam_results for each row execute function app.audit();
create trigger audit_invitations after insert or update or delete on public.invitations for each row execute function app.audit();
-- Center settings and billing, but not the counters that move on every admission or SMS
-- (those are already traced by the students and SMS history).
create trigger audit_centers after update on public.centers for each row
  when ((old.name, old.branch, old.phone, old.address, old.fee_due_day, old.plan, old.billing_cycle, old.trial, old.paid_until)
        is distinct from (new.name, new.branch, new.phone, new.address, new.fee_due_day, new.plan, new.billing_cycle, new.trial, new.paid_until))
  execute function app.audit();
create trigger audit_memberships after insert or update or delete on public.memberships for each row execute function app.audit();

-- ───────────────────────────── Length limits ─────────────────────────────
-- Every text a person can type has a sensible maximum, so nobody can fill the database
-- with megabytes in one field.

alter table public.invitations add constraint invitations_email_length check (char_length(email) <= 254);
alter table public.students add constraint students_text_lengths check (
  char_length(coalesce(photo_path, '')) <= 300 and char_length(class_time) <= 60 and char_length(school) <= 120
  and char_length(religion) <= 30 and char_length(blood_group) <= 5 and char_length(present_address) <= 300
  and char_length(permanent_address) <= 300 and char_length(guardian_name) <= 120 and char_length(referred_by) <= 120
  and char_length(course) <= 120 and char_length(course_class) <= 60
  and cardinality(subjects) <= 20 and char_length(array_to_string(subjects, '')) <= 600);
alter table public.transactions add constraint transactions_text_lengths check (
  char_length(ref) <= 40 and char_length(created_by_name) <= 80 and char_length(coalesce(void_reason, '')) <= 200);
alter table public.exams add constraint exams_text_lengths check (
  char_length(class_name) <= 60 and char_length(subject) <= 60 and char_length(time) <= 30 and char_length(type) <= 30);
alter table public.notices add constraint notices_text_lengths check (char_length(audience) <= 120);
alter table public.live_sessions add constraint live_text_lengths check (char_length(teacher) <= 120 and char_length(class_name) <= 60);
alter table public.recordings add constraint recordings_text_lengths check (
  char_length(teacher) <= 120 and char_length(class_name) <= 60 and char_length(coalesce(storage_path, '')) <= 300);
alter table public.sms_campaigns add constraint sms_text_lengths check (char_length(title) <= 200 and char_length(audience) <= 200);

-- ───────────────────────────── Integrity triggers ─────────────────────────────

-- A row can never move to another center, and a student's registration ID never changes.
create function app.guard_update() returns trigger language plpgsql as $$
begin
  if new.center_id is distinct from old.center_id then
    raise exception 'not_allowed: rows cannot move between centers';
  end if;
  if tg_table_name = 'students' then
    if new.reg_id is distinct from old.reg_id or new.created_by is distinct from old.created_by then
      raise exception 'not_allowed: registration ID is fixed';
    end if;
    new.updated_at := now();
  end if;
  if tg_table_name = 'student_private' then
    if new.student_id is distinct from old.student_id then raise exception 'not_allowed: student is fixed'; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger guard_students before update on public.students for each row execute function app.guard_update();
create trigger guard_student_private before update on public.student_private for each row execute function app.guard_update();
create trigger guard_exams before update on public.exams for each row execute function app.guard_update();
create trigger guard_notices before update on public.notices for each row execute function app.guard_update();
create trigger guard_live before update on public.live_sessions for each row execute function app.guard_update();
create trigger guard_recordings before update on public.recordings for each row execute function app.guard_update();

-- Who recorded a payment comes from the signed-in account, never from what the app sends.
-- (Without a signed-in user, for example when importing an old backup, the given name is kept.)
create function app.stamp_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_by_name := coalesce(app.staff_name(new.center_id), 'Staff');
  end if;
  return new;
end $$;
create trigger stamp_transactions before insert on public.transactions for each row execute function app.stamp_transaction();

-- Marks must fit the exam.
create function app.check_marks() returns trigger language plpgsql as $$
declare total integer;
begin
  select e.total_marks into total from public.exams e where e.id = new.exam_id;
  if new.marks > total then
    raise exception 'invalid_marks: % is more than the total of %', new.marks, total;
  end if;
  return new;
end $$;
create trigger check_marks before insert or update on public.exam_results for each row execute function app.check_marks();

-- ───────────────────────────── Row-level security ─────────────────────────────

alter table public.centers enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.students enable row level security;
alter table public.student_private enable row level security;
alter table public.transactions enable row level security;
alter table public.exams enable row level security;
alter table public.exam_results enable row level security;
alter table public.attendance enable row level security;
alter table public.notices enable row level security;
alter table public.live_sessions enable row level security;
alter table public.recordings enable row level security;
alter table public.sms_campaigns enable row level security;
alter table public.sms_campaign_recipients enable row level security;
alter table public.sms_purchases enable row level security;
alter table public.invoices enable row level security;
alter table public.audit_log enable row level security;

-- Centers: members read; owners and admins edit the profile (column grants below limit what).
create policy centers_read on public.centers for select to authenticated using (app.is_member(id));
create policy centers_edit on public.centers for update to authenticated
  using (app.can_write(id, app.manager_roles())) with check (app.can_write(id, app.manager_roles()));

-- Staff list: every member can see who else works at the center. Changes go through functions.
create policy memberships_read on public.memberships for select to authenticated using (app.is_member(center_id));
create policy memberships_self_update on public.memberships for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy invitations_read on public.invitations for select to authenticated using (app.has_role(center_id, '{owner}'));

-- Students: everyone reads (teachers need names for attendance); money roles add and edit.
create policy students_read on public.students for select to authenticated using (app.is_member(center_id));
create policy students_edit on public.students for update to authenticated
  using (app.can_write(center_id, app.money_roles())) with check (app.can_write(center_id, app.money_roles()));
-- Fees and guardian phones: money roles only. Teachers get nothing from this table.
create policy student_private_read on public.student_private for select to authenticated using (app.has_role(center_id, app.money_roles()));
create policy student_private_edit on public.student_private for update to authenticated
  using (app.can_write(center_id, app.money_roles())) with check (app.can_write(center_id, app.money_roles()));

-- Money: only money roles, and only reading or adding; voiding goes through a function.
create policy transactions_read on public.transactions for select to authenticated using (app.has_role(center_id, app.money_roles()));
create policy transactions_add on public.transactions for insert to authenticated
  with check (app.can_write(center_id, app.money_roles()) and student_id is null);

-- Teaching data: everyone reads, teaching roles write.
create policy exams_read on public.exams for select to authenticated using (app.is_member(center_id));
create policy exams_write on public.exams for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));
create policy results_read on public.exam_results for select to authenticated using (app.is_member(center_id));
create policy results_write on public.exam_results for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));
create policy attendance_read on public.attendance for select to authenticated using (app.is_member(center_id));
create policy attendance_write on public.attendance for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));
create policy notices_read on public.notices for select to authenticated using (app.is_member(center_id));
create policy notices_write on public.notices for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));
create policy live_read on public.live_sessions for select to authenticated using (app.is_member(center_id));
create policy live_write on public.live_sessions for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));
create policy recordings_read on public.recordings for select to authenticated using (app.is_member(center_id));
create policy recordings_write on public.recordings for all to authenticated
  using (app.can_write(center_id, app.teaching_roles())) with check (app.can_write(center_id, app.teaching_roles()));

-- SMS history: read by money roles; written only by send_sms(). Purchases and invoices are
-- written by the payment system (Phase 3), never by the app.
create policy sms_read on public.sms_campaigns for select to authenticated using (app.has_role(center_id, app.money_roles()));
create policy sms_recipients_read on public.sms_campaign_recipients for select to authenticated
  using (exists (select 1 from public.sms_campaigns c where c.id = campaign_id and app.has_role(c.center_id, app.money_roles())));
create policy sms_purchases_read on public.sms_purchases for select to authenticated using (app.has_role(center_id, app.money_roles()));
create policy invoices_read on public.invoices for select to authenticated using (app.has_role(center_id, '{owner}'));
create policy audit_read on public.audit_log for select to authenticated using (app.has_role(center_id, '{owner}'));

-- ───────────────────────────── Privileges ─────────────────────────────
-- Signed-out visitors get nothing. Signed-in users get table access that RLS then narrows;
-- columns that hold money or identity can't be written directly at all.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant usage on schema app to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

revoke insert, update, delete on public.centers, public.memberships, public.invitations,
  public.sms_campaigns, public.sms_campaign_recipients, public.sms_purchases, public.invoices,
  public.audit_log from authenticated;
grant update (name, branch, phone, address, fee_due_day) on public.centers to authenticated;
grant update (display_name, notifications_seen_at) on public.memberships to authenticated;

revoke insert, update, delete on public.transactions from authenticated;
-- id is the app's own, so a payment re-sent after a dropped connection can't be saved twice.
grant insert (id, center_id, ref, kind, title, category, method, amount, date) on public.transactions to authenticated;

-- Students are added only through admit_student(); staff edit the profile fields and
-- archive (active) or remove (deleted_at) a student, never the ID, center or history.
revoke insert, update, delete on public.students from authenticated;
grant update (name, photo_path, class_name, subjects, class_time, school, date_of_birth, gender, religion,
  blood_group, phone, whatsapp, present_address, permanent_address, guardian_name,
  referred_by, course, course_class, active, attendance_base, deleted_at)
  on public.students to authenticated;
-- The admission fee is history (it was charged at admission), so only the rest can change.
revoke insert, update, delete on public.student_private from authenticated;
grant update (monthly_fee, guardian_phone1, guardian_phone2) on public.student_private to authenticated;

-- ───────────────────────────── Functions the app calls ─────────────────────────────
-- Every function checks the caller's role itself, runs in one transaction, and raises an
-- error whose message starts with a stable code (not_allowed, plan_limit, insufficient_credits,
-- invalid_txn_id, duplicate_txn_id, ...) that the app turns into a friendly message.

-- Carrier rules, kept identical to src/lib/sms.ts: GSM text 160 (153 per part), Unicode 70 (67).
create function app.sms_parts(p_text text) returns integer
language sql immutable as $$
  select case
    when char_length(p_text) = 0 then 0
    when p_text ~ '[^\x01-\x7f]' then case when char_length(p_text) <= 70 then 1 else ceil(char_length(p_text) / 67.0)::int end
    else case when char_length(p_text) <= 160 then 1 else ceil(char_length(p_text) / 153.0)::int end
  end
$$;

create function app.require_role(p_center uuid, p_roles public.member_role[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app.has_role(p_center, p_roles) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;

-- Like require_role, for actions that add or change data: these stop when the plan expires.
create function app.require_write(p_center uuid, p_roles public.member_role[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role(p_center, p_roles);
  if not app.subscription_ok(p_center) then
    raise exception 'subscription_expired' using errcode = '42501';
  end if;
end $$;


create function app.plan_student_limit(p_plan public.plan_id) returns integer language sql immutable as $$
  select case p_plan when 'basic' then 200 when 'pro' then 1500 else 2147483647 end
$$;

/** Signs a new center up: the caller becomes its owner. */
create function public.create_center(p_name text, p_owner_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_center uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select count(*) from public.memberships where user_id = auth.uid() and role = 'owner') >= 5 then
    raise exception 'too_many_centers';
  end if;
  -- One free trial at a time: a second center starts only once the first one is paid for.
  if exists (select 1 from public.memberships m join public.centers c on c.id = m.center_id
             where m.user_id = auth.uid() and m.role = 'owner' and c.trial) then
    raise exception 'trial_in_use';
  end if;
  insert into public.centers (name) values (trim(p_name)) returning id into v_center;
  insert into public.memberships (center_id, user_id, role, display_name) values (v_center, auth.uid(), 'owner', trim(p_owner_name));
  return v_center;
end $$;

/**
 * Admits a student and books the admission fee as income, in one step: either both are saved
 * or neither is. The registration ID comes from the center's own counter.
 */
create function public.admit_student(p_center uuid, p_student jsonb, p_payment_method public.payment_method default 'Cash',
                                     p_request_id uuid default null)
returns public.students
language plpgsql security definer set search_path = '' as $$
declare
  v_center public.centers;
  v_count integer;
  v_student public.students;
  v_private public.student_private;
begin
  perform app.require_write(p_center, app.money_roles());

  -- The same admission sent again (say, retried after the connection dropped) returns the first one.
  if p_request_id is not null then
    select * into v_student from public.students where id = p_request_id;
    if found then
      if v_student.center_id <> p_center then raise exception 'not_allowed' using errcode = '42501'; end if;
      return v_student;
    end if;
  end if;

  select * into v_center from public.centers where id = p_center for update;
  select count(*) into v_count from public.students where center_id = p_center and active and deleted_at is null;
  if v_count >= app.plan_student_limit(v_center.plan) then
    raise exception 'plan_limit: % allows % active students', v_center.plan, app.plan_student_limit(v_center.plan);
  end if;

  update public.centers set reg_counter = reg_counter + 1 where id = p_center returning * into v_center;

  -- Fields the app leaves out (or sends empty) take the same defaults as the table.
  v_student := jsonb_populate_record(null::public.students,
    jsonb_build_object('subjects', '[]'::jsonb, 'class_time', '', 'school', '', 'gender', 'other', 'religion', '',
      'blood_group', '', 'phone', '', 'whatsapp', '', 'present_address', '', 'permanent_address', '',
      'guardian_name', '', 'referred_by', '', 'course', '', 'course_class', '') || jsonb_strip_nulls(p_student));
  v_private := jsonb_populate_record(null::public.student_private,
    jsonb_build_object('admission_fee', 0, 'monthly_fee', 0, 'guardian_phone1', '', 'guardian_phone2', '')
    || jsonb_strip_nulls(p_student));
  v_student.id := coalesce(p_request_id, gen_random_uuid());
  v_student.center_id := p_center;
  v_student.reg_id := format('REG-%s-%s', to_char(app.today(), 'YYYY'), lpad(v_center.reg_counter::text, 4, '0'));
  v_student.active := true;
  v_student.deleted_at := null;
  v_student.created_by := auth.uid();
  v_student.created_at := now();
  v_student.updated_at := now();
  v_student.subjects := coalesce(v_student.subjects, '{}');
  v_student.admission_date := coalesce(v_student.admission_date, app.today());
  insert into public.students select v_student.*;

  v_private.student_id := v_student.id;
  v_private.center_id := p_center;
  v_private.updated_at := now();
  insert into public.student_private select v_private.*;

  if v_private.admission_fee > 0 then
    insert into public.transactions (center_id, ref, kind, title, category, method, amount, date, student_id)
    values (p_center, format('INV-%s', substr(md5(random()::text), 1, 8)), 'income', format('Admission fee — %s', v_student.name),
            'Admission fee', p_payment_method, v_private.admission_fee, v_student.admission_date, v_student.id);
  end if;

  return v_student;
end $$;

/**
 * Records a tuition payment for one month. bKash/Nagad payments need their TrxID, and the
 * same TrxID can't be recorded twice in a center.
 */
create function public.collect_tuition(p_center uuid, p_student uuid, p_amount integer, p_method public.payment_method,
                                       p_for_month text, p_txn_id text default null, p_request_id uuid default null)
returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare
  v_student public.students;
  v_txn_id text := nullif(upper(trim(coalesce(p_txn_id, ''))), '');
  v_row public.transactions;
  v_constraint text;
begin
  perform app.require_write(p_center, app.money_roles());

  if p_request_id is not null then
    select * into v_row from public.transactions where id = p_request_id;
    if found then
      if v_row.center_id <> p_center then raise exception 'not_allowed' using errcode = '42501'; end if;
      return v_row;
    end if;
  end if;

  select * into v_student from public.students where id = p_student and center_id = p_center and deleted_at is null;
  if not found then raise exception 'student_not_found'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'invalid_amount'; end if;
  if p_method in ('bKash', 'Nagad') and (v_txn_id is null or v_txn_id !~ '^[A-Z0-9]{8,12}$') then
    raise exception 'invalid_txn_id';
  end if;

  begin
    insert into public.transactions (id, center_id, ref, kind, title, category, method, amount, date, student_id, for_month, txn_id)
    values (coalesce(p_request_id, gen_random_uuid()), p_center, format('INV-%s', substr(md5(random()::text), 1, 8)), 'income', format('Monthly tuition — %s', v_student.name),
            'Tuition fee', p_method, p_amount, app.today(), p_student, p_for_month, v_txn_id)
    returning * into v_row;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'transactions_txn_id_once' then
      raise exception 'duplicate_txn_id: % is already recorded', v_txn_id;
    end if;
    raise;
  end;
  return v_row;
end $$;

/** Voids a payment or expense (the app's "delete"). It stays in the trail and can be restored. */
create function public.void_transaction(p_id uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_center uuid;
begin
  select center_id into v_center from public.transactions where id = p_id;
  if v_center is null then raise exception 'not_found'; end if;
  perform app.require_write(v_center, app.money_roles());
  update public.transactions set voided_at = now(), voided_by = auth.uid(), void_reason = left(p_reason, 200)
  where id = p_id and voided_at is null;
end $$;

create function public.restore_transaction(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_center uuid;
begin
  select center_id into v_center from public.transactions where id = p_id;
  if v_center is null then raise exception 'not_found'; end if;
  perform app.require_write(v_center, app.money_roles());
  begin
    update public.transactions set voided_at = null, voided_by = null, void_reason = null where id = p_id;
  exception when unique_violation then
    raise exception 'duplicate_txn_id: this TrxID was recorded again after it was voided';
  end;
end $$;

/**
 * Queues an SMS to the guardians of the given students and takes the credits, all at once.
 * Credits are worked out here from the message, so the app can't under-charge.
 */
create function public.send_sms(p_center uuid, p_title text, p_audience text, p_message text, p_students uuid[],
                                p_request_id uuid default null)
returns public.sms_campaigns
language plpgsql security definer set search_path = '' as $$
declare
  v_recipients integer;
  v_credits integer;
  v_campaign public.sms_campaigns;
begin
  perform app.require_write(p_center, app.all_roles());
  if p_request_id is not null then
    select * into v_campaign from public.sms_campaigns where id = p_request_id;
    if found then
      if v_campaign.center_id <> p_center then raise exception 'not_allowed' using errcode = '42501'; end if;
      return v_campaign;
    end if;
  end if;
  if char_length(coalesce(p_message, '')) = 0 then raise exception 'empty_message'; end if;

  select count(*) into v_recipients from public.students s join public.student_private sp on sp.student_id = s.id
  where s.center_id = p_center and s.id = any (p_students) and s.deleted_at is null and sp.guardian_phone1 <> '';
  if v_recipients = 0 then raise exception 'no_recipients'; end if;
  v_credits := app.sms_parts(p_message) * v_recipients;

  update public.centers set sms_balance = sms_balance - v_credits where id = p_center and sms_balance >= v_credits;
  if not found then raise exception 'insufficient_credits: % needed', v_credits; end if;

  insert into public.sms_campaigns (id, center_id, title, audience, message, recipients, credits, sent_by)
  values (coalesce(p_request_id, gen_random_uuid()), p_center, left(p_title, 200), left(p_audience, 200), p_message, v_recipients, v_credits, auth.uid())
  returning * into v_campaign;
  insert into public.sms_campaign_recipients (campaign_id, student_id, phone)
  select v_campaign.id, s.id, sp.guardian_phone1 from public.students s join public.student_private sp on sp.student_id = s.id
  where s.center_id = p_center and s.id = any (p_students) and s.deleted_at is null and sp.guardian_phone1 <> '';
  return v_campaign;
end $$;

/** Owner invites a staff member by email with a role. Returns the invitation token. */
create function public.invite_staff(p_center uuid, p_email text, p_role public.member_role) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  perform app.require_write(p_center, '{owner}');
  if p_role = 'owner' then raise exception 'not_allowed: a center has one owner'; end if;
  if (select count(*) from public.invitations where center_id = p_center and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_invitations: at most 20 a day';
  end if;
  insert into public.invitations (center_id, email, role, invited_by) values (p_center, lower(trim(p_email)), p_role, auth.uid())
  returning token into v_token;
  return v_token;
end $$;

/** Owner withdraws an invitation that hasn't been accepted (for example, sent to the wrong email). */
create function public.cancel_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_center uuid;
begin
  select center_id into v_center from public.invitations where id = p_invitation and accepted_at is null;
  if v_center is null then raise exception 'invitation_invalid'; end if;
  perform app.require_role(v_center, '{owner}');
  delete from public.invitations where id = p_invitation;
end $$;

/** The invited person, signed in with the invited email, joins the center. */
create function public.accept_invitation(p_token text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.invitations;
begin
  if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into inv from public.invitations where token = p_token for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then raise exception 'invitation_invalid'; end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> inv.email then raise exception 'invitation_wrong_email'; end if;
  insert into public.memberships (center_id, user_id, role, display_name) values (inv.center_id, auth.uid(), inv.role, trim(p_display_name))
  on conflict (center_id, user_id) do nothing;
  update public.invitations set accepted_at = now() where id = inv.id;
  return inv.center_id;
end $$;

/** Owner changes a staff member's role or removes them. The owner can't be changed this way. */
create function public.set_staff_role(p_center uuid, p_user uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role(p_center, '{owner}');
  if p_role = 'owner' or p_user = auth.uid() then raise exception 'not_allowed: ownership is not transferred here'; end if;
  update public.memberships set role = p_role where center_id = p_center and user_id = p_user and role <> 'owner';
end $$;

create function public.remove_staff(p_center uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role(p_center, '{owner}');
  if p_user = auth.uid() then raise exception 'not_allowed: the owner cannot remove themselves'; end if;
  delete from public.memberships where center_id = p_center and user_id = p_user and role <> 'owner';
end $$;

-- Functions are callable only by signed-in users (each still checks the caller's role).
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema app to authenticated;

-- Supabase opens every new table and function in public to signed-out visitors (anon) and
-- signed-in users by default. Turn that off for everything this project creates from here on:
-- a table added later stays closed until a migration opens it on purpose, with RLS.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
