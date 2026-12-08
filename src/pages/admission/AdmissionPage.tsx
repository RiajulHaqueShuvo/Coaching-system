import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Calendar, Camera, Check, CircleCheck, Clock, Save, UserPlus } from 'lucide-react'
import {
  AffixInput, Button, Checkbox, EmptyState, Field, FormSection, Modal, PageHeader, Select,
} from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'
import {
  BLOOD_GROUPS, CLASSES, CLASS_TIMES, COURSE_CLASSES, COURSES, PAYMENT_METHODS, REFERRAL_SOURCES, RELIGIONS, SUBJECTS,
} from '../../data/constants'
import { useToast } from '../../lib/toast'
import { compressImage } from '../../lib/export'
import { printReceipt } from '../../lib/documents'
import { cn, formatBdPhone, formatNumber, initials } from '../../lib/utils'
import { admitStudent, nextRegistrationId, updateStudent } from '../../store/actions'
import { getState, useDB } from '../../store/store'
import type { PaymentMethod } from '../../store/types'
import {
  SECTIONS, emptyAdmission, formToStudent, studentToForm, validateAdmission,
  type AdmissionForm, type FieldName, type Gender,
} from './schema'

const DRAFT_KEY = 'edupilot.admissionDraft'
const DRAFT_DEBOUNCE_MS = 700
const MAX_PHOTO_BYTES = 2 * 1024 * 1024

function loadDraft(): AdmissionForm | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    // The registration ID always comes fresh from the store, never from an old draft.
    return raw ? { ...emptyAdmission(nextRegistrationId()), ...JSON.parse(raw), registrationId: nextRegistrationId() } : null
  } catch {
    // A corrupted draft is not worth blocking the form over — start fresh.
    localStorage.removeItem(DRAFT_KEY)
    return null
  }
}

export default function AdmissionPage() {
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const editing = useDB((db) => (editId ? db.students.find((s) => s.id === editId) : undefined))
  if (editId && !editing) {
    return <div className="card"><EmptyState icon={UserPlus} title="Student not found" body={`No student with ID ${editId}. They may have been deleted.`} /></div>
  }
  // Re-mount the form when switching between "new" and a specific student.
  return <AdmissionForm key={editId ?? 'new'} editId={editing?.id} />
}

function AdmissionForm({ editId }: { editId?: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const isEdit = Boolean(editId)
  const regCounter = useDB((db) => db.regCounter)

  const [form, setForm] = useState<AdmissionForm>(() => {
    const existing = editId ? getState().students.find((s) => s.id === editId) : undefined
    return existing ? studentToForm(existing) : loadDraft() ?? emptyAdmission(nextRegistrationId())
  })
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [saving, setSaving] = useState<null | 'save' | 'another'>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => (editId ? getState().students.find((s) => s.id === editId)?.photo ?? null : null))
  const [photoError, setPhotoError] = useState<string>()
  const [draftSavedAt, setDraftSavedAt] = useState<Date | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [activeSection, setActiveSection] = useState<string>(SECTIONS[0].id)
  const photoInputRef = useRef<HTMLInputElement>(null)

  // Another tab may admit a student meanwhile; keep the shown ID accurate.
  useEffect(() => {
    if (!isEdit) setForm((f) => ({ ...f, registrationId: nextRegistrationId() }))
  }, [regCounter, isEdit])

  const errors = useMemo(() => validateAdmission(form), [form])
  const isDirty = useMemo(() => {
    if (isEdit) return true
    const blank = emptyAdmission(form.registrationId)
    return (Object.keys(blank) as FieldName[]).some(
      (k) => k !== 'registrationId' && JSON.stringify(form[k]) !== JSON.stringify(blank[k]),
    ) || Boolean(photoUrl)
  }, [form, isEdit, photoUrl])

  const sectionComplete = useMemo(
    () => Object.fromEntries(SECTIONS.map((s) => [s.id, s.fields.every((f) => !errors[f])])),
    [errors],
  )
  const completedCount = Object.values(sectionComplete).filter(Boolean).length

  /* ── Draft autosave (new admissions only) ── */
  useEffect(() => {
    if (isEdit || !isDirty) return
    const timer = window.setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form))
      setDraftSavedAt(new Date())
    }, DRAFT_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [form, isDirty, isEdit])

  /* ── Scroll-spy for the stepper ── */
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActiveSection(visible[0].target.id)
      },
      { rootMargin: '-30% 0px -60% 0px' },
    )
    SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  /* ── Field helpers ── */
  const update = useCallback(<K extends FieldName>(field: K, value: AdmissionForm[K]) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      // Keep mirrored fields in sync while their "same as" box is ticked.
      if (next.whatsappSameAsPhone && (field === 'phone' || field === 'whatsappSameAsPhone')) next.whatsapp = next.phone
      if (next.permanentSameAsPresent && (field === 'presentAddress' || field === 'permanentSameAsPresent')) next.permanentAddress = next.presentAddress
      return next
    })
  }, [])

  const touch = useCallback((field: FieldName) => setTouched((t) => (t[field] ? t : { ...t, [field]: true })), [])
  const errorFor = (field: FieldName) => ((touched[field] || submitAttempted) ? errors[field] : undefined)

  /** Spreads value/onChange/onBlur/aria-invalid onto a text input or select. */
  const bind = (field: Exclude<FieldName, 'subjects' | 'gender' | 'whatsappSameAsPhone' | 'permanentSameAsPresent' | 'paymentMethod'>) => ({
    id: field,
    name: field,
    value: form[field] as string,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => update(field, e.target.value),
    onBlur: () => touch(field),
    'aria-invalid': errorFor(field) ? true : undefined,
  })

  const bindPhone = (field: 'phone' | 'whatsapp' | 'guardianPhone1' | 'guardianPhone2') => ({
    ...bind(field),
    inputMode: 'numeric' as const,
    autoComplete: 'tel-national',
    placeholder: '01XXX XXX XXX',
    onChange: (e: ChangeEvent<HTMLInputElement>) => update(field, formatBdPhone(e.target.value)),
  })

  const bindAmount = (field: 'admissionFee' | 'monthlyFee') => ({
    ...bind(field),
    inputMode: 'numeric' as const,
    value: form[field] ? formatNumber(Number(form[field])) : '',
    onChange: (e: ChangeEvent<HTMLInputElement>) => update(field, e.target.value.replace(/\D/g, '').slice(0, 7)),
  })

  /* ── Photo ── */
  const onPhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setPhotoError('Only JPG or PNG images are allowed')
    if (file.size > MAX_PHOTO_BYTES) return setPhotoError('Image is larger than 2 MB')
    try {
      setPhotoUrl(await compressImage(file))
      setPhotoError(undefined)
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Could not read this image')
    }
  }

  /* ── Navigation ── */
  const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const resetForm = () => {
    localStorage.removeItem(DRAFT_KEY)
    setForm(emptyAdmission(nextRegistrationId()))
    setTouched({})
    setSubmitAttempted(false)
    setPhotoUrl(null)
    setDraftSavedAt(null)
  }

  const submit = async (mode: 'save' | 'another') => {
    setSubmitAttempted(true)
    const firstInvalid = SECTIONS.flatMap((s) => s.fields).find((f) => errors[f])
    if (firstInvalid) {
      toast({ tone: 'error', title: 'Please fix the highlighted fields', description: `${Object.keys(errors).length} field(s) need your attention.` })
      const el = document.getElementById(firstInvalid)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus({ preventScroll: true })
      return
    }

    setSaving(mode)
    // Brief pause so the save feels deliberate; real API latency will replace it.
    await new Promise((resolve) => setTimeout(resolve, 400))
    const record = formToStudent(form, photoUrl ?? undefined)

    if (isEdit && editId) {
      updateStudent(editId, record)
      setSaving(null)
      toast({ tone: 'success', title: 'Student updated', description: `${record.name} · ${editId}` })
      navigate('/students')
      return
    }

    const student = admitStudent(record, form.paymentMethod)
    const receipt = getState().transactions.find((t) => t.studentId === student.id && t.category === 'Admission fee')
    setSaving(null)
    toast({
      tone: 'success',
      title: 'Admission saved',
      description: `${student.name} · ${student.id}`,
      action: receipt ? { label: 'Print receipt', onClick: () => printReceipt(receipt, getState().settings, student) } : undefined,
    })
    resetForm()
    if (mode === 'save') navigate('/students')
    else window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onCancel = () => (isDirty ? setConfirmDiscard(true) : navigate(isEdit ? '/students' : '/'))


  return (
    <>
      <PageHeader
        title={isEdit ? 'Edit Student' : 'New Admission'}
        crumb={isEdit ? 'Edit student' : 'Admission'}
        description={isEdit ? `Update ${form.studentName || 'this student'}'s details. Changes apply immediately.` : 'Add a student and configure their course and payment details.'}
        actions={
          <>
            <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            <Button icon={Save} loading={saving === 'save'} onClick={() => submit('save')}>{isEdit ? 'Save changes' : 'Save Admission'}</Button>
          </>
        }
      />

      {/* Stepper */}
      <nav aria-label="Admission steps" className="sticky top-[72px] z-20 -mx-2 mb-3 bg-gradient-to-b from-canvas from-75% to-transparent px-2 pt-3 pb-3">
        <ol className="card flex items-center gap-2 px-3 py-3 sm:px-5">
          {SECTIONS.map((section, index) => {
            const isActive = activeSection === section.id
            const isDone = sectionComplete[section.id]
            return (
              <li key={section.id} className="flex flex-1 items-center gap-2 last:flex-none">
                <button
                  type="button"
                  onClick={() => scrollToSection(section.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className="group flex items-center gap-2.5 rounded-lg p-1 pr-2 transition hover:bg-gray-50"
                >
                  <span className="sr-only">Step {section.step}: </span>
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold transition-all',
                      isActive ? 'bg-brand-600 text-white shadow-brand' : isDone ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-gray-100 text-muted',
                    )}
                  >
                    {isDone && !isActive ? <Check className="size-4" strokeWidth={3} /> : section.step}
                  </span>
                  <span className={cn('hidden text-[13px] font-semibold whitespace-nowrap md:block', isActive ? 'text-ink' : 'text-muted group-hover:text-ink')}>
                    {section.label}
                  </span>
                  <span className="sr-only md:hidden">{section.label}</span>
                  {isDone && <span className="sr-only"> (complete)</span>}
                </button>
                {index < SECTIONS.length - 1 && (
                  <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                    <span className={cn('block h-full bg-emerald-400 transition-[width] duration-500', isDone ? 'w-full' : 'w-0')} />
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      <form noValidate onSubmit={(e) => { e.preventDefault(); submit('save') }} className="space-y-6">
        {/* 01 — Registration */}
        <FormSection id="registration" step="01" title="Registration Details" description="Select the student's academic placement and schedule.">
          <Field label="Registration ID" htmlFor="registrationId" hint="Generated automatically by the system">
            <input id="registrationId" className="input font-medium tracking-wide" value={form.registrationId} disabled readOnly />
          </Field>
          <Field label="Class" htmlFor="className" required error={errorFor('className')}>
            <Select {...bind('className')}>
              <option value="" disabled>Select class</option>
              {CLASSES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Subject" htmlFor="subjects" required error={errorFor('subjects')} hint="You can select more than one subject">
            <MultiSelect
              id="subjects"
              options={SUBJECTS}
              value={form.subjects}
              onChange={(v) => { update('subjects', v); touch('subjects') }}
              placeholder="Select subjects"
              invalid={Boolean(errorFor('subjects'))}
            />
          </Field>
          <Field label="Class Time" htmlFor="classTime" required error={errorFor('classTime')}>
            <div className="relative">
              <Select {...bind('classTime')} className="pr-16">
                <option value="" disabled>Select a time slot</option>
                {CLASS_TIMES.map((t) => <option key={t}>{t}</option>)}
              </Select>
              <Clock className="pointer-events-none absolute top-1/2 right-10 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            </div>
          </Field>
        </FormSection>

        {/* 02 — Student */}
        <FormSection id="student" step="02" title="Student Information" description="Provide the student's personal and contact information.">
          <div className="md:col-span-2">
            <p className="mb-3 text-[13px] font-semibold text-ink-soft">Student Photo <span className="text-red-500">*</span></p>
            <div className="flex items-center gap-5">
              <div className="relative">
                {photoUrl ? (
                  <img src={photoUrl} alt="Student preview" className="size-20 rounded-full object-cover ring-4 ring-brand-50" />
                ) : (
                  <span className="grid size-20 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-xl font-bold text-white ring-4 ring-brand-50">
                    {initials(form.studentName) || <UserPlus className="size-7 opacity-80" />}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label="Upload photo"
                  className="absolute -right-0.5 -bottom-0.5 grid size-7 place-items-center rounded-full border-2 border-white bg-brand-600 text-white shadow-card transition hover:bg-brand-700"
                >
                  <Camera className="size-3.5" />
                </button>
              </div>
              <div>
                <Button variant="secondary" size="sm" icon={Camera} onClick={() => photoInputRef.current?.click()}>
                  {photoUrl ? 'Change photo' : 'Upload photo'}
                </Button>
                <p className={cn('mt-2 text-xs', photoError ? 'font-medium text-red-600' : 'text-muted')}>{photoError ?? 'JPG or PNG. Max size 2 MB.'}</p>
              </div>
              <input ref={photoInputRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={onPhotoSelected} />
            </div>
          </div>

          <Field label="Student Name" htmlFor="studentName" required error={errorFor('studentName')}>
            <input {...bind('studentName')} className="input" placeholder="e.g. Tanvir Ahmed Sakib" autoComplete="off" />
          </Field>
          <Field label="School / College" htmlFor="school" required error={errorFor('school')}>
            <input {...bind('school')} className="input" placeholder="e.g. Dhaka Residential Model College" />
          </Field>
          <Field label="Date of Birth" htmlFor="dateOfBirth" required error={errorFor('dateOfBirth')}>
            <AffixInput {...bind('dateOfBirth')} type="date" max={new Date().toISOString().slice(0, 10)} suffix={<Calendar className="size-4" />} className="[&::-webkit-calendar-picker-indicator]:opacity-0" />
          </Field>
          <fieldset>
            <legend className="mb-2 block text-[13px] font-semibold text-ink-soft">Gender <span className="text-red-500">*</span></legend>
            <div className="flex h-11 items-center gap-6">
              {(['male', 'female', 'other'] as Gender[]).map((g) => (
                <label key={g} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft capitalize">
                  <input type="radio" name="gender" value={g} checked={form.gender === g} onChange={() => update('gender', g)} className="size-4 cursor-pointer accent-brand-600" />
                  {g}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Religion" htmlFor="religion" required error={errorFor('religion')}>
            <Select {...bind('religion')}>
              <option value="" disabled>Select religion</option>
              {RELIGIONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Blood Group" htmlFor="bloodGroup">
            <Select {...bind('bloodGroup')}>
              <option value="">Unknown</option>
              {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
            </Select>
          </Field>
          <Field label="Phone Number" htmlFor="phone" required error={errorFor('phone')}>
            <AffixInput {...bindPhone('phone')} prefix="+88" />
          </Field>
          <Field label="WhatsApp Number" htmlFor="whatsapp" required error={errorFor('whatsapp')}>
            <AffixInput {...bindPhone('whatsapp')} prefix="+88" disabled={form.whatsappSameAsPhone} />
            <div className="mt-2">
              <Checkbox label="Same as phone number" checked={form.whatsappSameAsPhone} onChange={(v) => update('whatsappSameAsPhone', v)} />
            </div>
          </Field>
          <Field label="Present Address" htmlFor="presentAddress" required error={errorFor('presentAddress')}>
            <textarea {...bind('presentAddress')} className="input" rows={3} placeholder="House, road, area, city" />
          </Field>
          <Field label="Permanent Address" htmlFor="permanentAddress" required error={errorFor('permanentAddress')}>
            <textarea {...bind('permanentAddress')} className="input" rows={3} placeholder="Village, upazila, district" disabled={form.permanentSameAsPresent} />
            <div className="mt-2">
              <Checkbox label="Same as present address" checked={form.permanentSameAsPresent} onChange={(v) => update('permanentSameAsPresent', v)} />
            </div>
          </Field>
        </FormSection>

        {/* 03 — Guardian */}
        <FormSection id="guardian" step="03" title="Guardian Information" description="Add the primary guardian and emergency contact details.">
          <Field label="Guardian Name" htmlFor="guardianName" required error={errorFor('guardianName')}>
            <input {...bind('guardianName')} className="input" placeholder="e.g. Md. Kamal Ahmed" />
          </Field>
          <Field label="Phone Number 1" htmlFor="guardianPhone1" required error={errorFor('guardianPhone1')}>
            <AffixInput {...bindPhone('guardianPhone1')} prefix="+88" />
          </Field>
          <Field label="Phone Number 2" htmlFor="guardianPhone2" error={errorFor('guardianPhone2')} hint="Optional emergency contact">
            <AffixInput {...bindPhone('guardianPhone2')} prefix="+88" />
          </Field>
        </FormSection>

        {/* 04 — Fees */}
        <FormSection id="fee" step="04" title="Admission Type / Fee Details" description="Set the admission package, recurring fee, and referral source.">
          <Field label="Admission Fee" htmlFor="admissionFee" required error={errorFor('admissionFee')}>
            <AffixInput {...bindAmount('admissionFee')} prefix="৳" placeholder="5,000" />
          </Field>
          <Field label="Admission Date" htmlFor="admissionDate" required error={errorFor('admissionDate')}>
            <AffixInput {...bind('admissionDate')} type="date" suffix={<Calendar className="size-4" />} className="[&::-webkit-calendar-picker-indicator]:opacity-0" />
          </Field>
          <Field label="Monthly Tuition Fee" htmlFor="monthlyFee" required error={errorFor('monthlyFee')}>
            <AffixInput {...bindAmount('monthlyFee')} prefix="৳" placeholder="3,500" />
          </Field>
          <Field label="Referred By" htmlFor="referredBy">
            <Select {...bind('referredBy')}>
              <option value="">No referral</option>
              {REFERRAL_SOURCES.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Course" htmlFor="course" required error={errorFor('course')}>
            <Select {...bind('course')}>
              <option value="" disabled>Select course</option>
              {COURSES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Class" htmlFor="courseClass" required error={errorFor('courseClass')}>
            <Select {...bind('courseClass')}>
              <option value="" disabled>Select class group</option>
              {COURSE_CLASSES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>

          {!isEdit && (
            <Field label="Admission fee paid by" htmlFor="paymentMethod" hint="Recorded in Income with a printable receipt">
              <Select id="paymentMethod" value={form.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
              </Select>
            </Field>
          )}

          {!isEdit && (form.admissionFee || form.monthlyFee) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50/60 px-4 py-3.5 ring-1 ring-brand-100 md:col-span-2">
              <p className="text-[13px] text-ink-soft">
                Collect today <span className="text-muted">(admission fee)</span>
                {form.monthlyFee && <span className="block text-xs text-muted">Monthly tuition of ৳{formatNumber(Number(form.monthlyFee))} is then collected from the Fee page.</span>}
              </p>
              <p className="text-lg font-bold text-brand-700 tabular-nums">৳{formatNumber(Number(form.admissionFee || 0))}</p>
            </div>
          )}
        </FormSection>

        {/* Sticky action bar */}
        <div className="sticky bottom-4 z-20">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-pop backdrop-blur sm:px-5">
            <div className="hidden items-center gap-3 sm:flex">
              <span className="relative grid size-10 place-items-center">
                <svg viewBox="0 0 36 36" className="size-10 -rotate-90" aria-hidden>
                  <circle cx="18" cy="18" r="15" fill="none" stroke="#eef2ff" strokeWidth="4" />
                  <circle cx="18" cy="18" r="15" fill="none" stroke="#4f46e5" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(completedCount / SECTIONS.length) * 94.2} 94.2`} className="transition-[stroke-dasharray] duration-500" />
                </svg>
                <span className="absolute text-[10px] font-bold text-brand-700">{completedCount}/{SECTIONS.length}</span>
              </span>
              <div className="leading-tight">
                <p className="text-[13px] font-semibold text-ink">{isEdit ? `Editing ${form.registrationId}` : 'New student admission'}</p>
                <p className="text-xs text-muted">
                  {draftSavedAt ? (
                    <span className="inline-flex items-center gap-1"><CircleCheck className="size-3 text-emerald-500" /> Draft saved {draftSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  ) : (
                    <>Fields marked with <span className="text-red-500">*</span> are required</>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-1 gap-2.5 sm:flex-none [&>button]:flex-1 sm:[&>button]:flex-none">
              <Button variant="secondary" icon={Save} loading={saving === 'save'} type="submit">Save</Button>
              {!isEdit && <Button icon={UserPlus} loading={saving === 'another'} onClick={() => submit('another')}>Save &amp; Add Another</Button>}
            </div>
          </div>
        </div>
      </form>

      <Modal
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title={isEdit ? 'Discard your changes?' : 'Discard this admission?'}
        description="The information you entered will be lost. This cannot be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
            <Button variant="danger" onClick={() => { if (!isEdit) resetForm(); setConfirmDiscard(false); navigate(isEdit ? '/students' : '/') }}>Discard</Button>
          </>
        }
      >
        <p className="text-sm text-muted">A draft is kept automatically while you work. Discarding also removes the saved draft.</p>
      </Modal>
    </>
  )
}
