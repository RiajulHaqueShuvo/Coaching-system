import { todayISO } from '../../lib/dates'
import { isValidBdPhone } from '../../lib/utils'
import type { NewStudent } from '../../store/actions'
import type { PaymentMethod, Student } from '../../store/types'

export type { Gender } from '../../store/types'
import type { Gender } from '../../store/types'

export interface AdmissionForm {
  registrationId: string
  className: string
  subjects: string[]
  classTime: string
  studentName: string
  school: string
  dateOfBirth: string
  gender: Gender
  religion: string
  bloodGroup: string
  phone: string
  whatsapp: string
  whatsappSameAsPhone: boolean
  presentAddress: string
  permanentAddress: string
  permanentSameAsPresent: boolean
  guardianName: string
  guardianPhone1: string
  guardianPhone2: string
  admissionFee: string
  admissionDate: string
  monthlyFee: string
  referredBy: string
  course: string
  courseClass: string
  paymentMethod: PaymentMethod
}

export type FieldName = keyof AdmissionForm
export type FormErrors = Partial<Record<FieldName, string>>

/** Sections drive both the stepper and the "is this step complete?" check. */
export const SECTIONS = [
  { id: 'registration', step: '01', label: 'Registration', fields: ['className', 'subjects', 'classTime'] },
  { id: 'student', step: '02', label: 'Student', fields: ['studentName', 'school', 'dateOfBirth', 'religion', 'phone', 'whatsapp', 'presentAddress', 'permanentAddress'] },
  { id: 'guardian', step: '03', label: 'Guardian', fields: ['guardianName', 'guardianPhone1', 'guardianPhone2'] },
  { id: 'fee', step: '04', label: 'Fee details', fields: ['admissionFee', 'admissionDate', 'monthlyFee', 'course', 'courseClass'] },
] as const satisfies readonly { id: string; step: string; label: string; fields: readonly FieldName[] }[]

export function emptyAdmission(registrationId: string): AdmissionForm {
  return {
    registrationId,
    className: '',
    subjects: [],
    classTime: '',
    studentName: '',
    school: '',
    dateOfBirth: '',
    gender: 'male',
    religion: '',
    bloodGroup: '',
    phone: '',
    whatsapp: '',
    whatsappSameAsPhone: true,
    presentAddress: '',
    permanentAddress: '',
    permanentSameAsPresent: false,
    guardianName: '',
    guardianPhone1: '',
    guardianPhone2: '',
    admissionFee: '',
    admissionDate: todayISO(),
    monthlyFee: '',
    referredBy: '',
    course: '',
    courseClass: '',
    paymentMethod: 'Cash',
  }
}

const REQUIRED_MESSAGE = 'This field is required'
const PHONE_MESSAGE = 'Enter a valid 11-digit phone number'

export function validateAdmission(form: AdmissionForm): FormErrors {
  const errors: FormErrors = {}
  const requireText = (field: FieldName) => {
    const value = form[field]
    if (typeof value === 'string' && !value.trim()) errors[field] = REQUIRED_MESSAGE
  }

  ;(['className', 'classTime', 'studentName', 'school', 'dateOfBirth', 'religion', 'presentAddress', 'permanentAddress',
    'guardianName', 'admissionDate', 'course', 'courseClass'] as const).forEach(requireText)

  if (form.subjects.length === 0) errors.subjects = 'Select at least one subject'
  if (form.studentName.trim() && form.studentName.trim().length < 3) errors.studentName = 'Name looks too short'

  if (form.dateOfBirth) {
    const age = (Date.now() - new Date(form.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000)
    if (age < 5 || age > 30) errors.dateOfBirth = 'Please check the date of birth'
  }

  const checkPhone = (field: 'phone' | 'whatsapp' | 'guardianPhone1' | 'guardianPhone2', required: boolean) => {
    const value = form[field].trim()
    if (!value) {
      if (required) errors[field] = REQUIRED_MESSAGE
    } else if (!isValidBdPhone(value)) {
      errors[field] = PHONE_MESSAGE
    }
  }
  checkPhone('phone', true)
  checkPhone('whatsapp', true)
  checkPhone('guardianPhone1', true)
  checkPhone('guardianPhone2', false)

  const checkAmount = (field: 'admissionFee' | 'monthlyFee') => {
    const raw = form[field].replace(/,/g, '')
    if (!raw) errors[field] = REQUIRED_MESSAGE
    else if (!/^\d+$/.test(raw) || Number(raw) <= 0) errors[field] = 'Enter a valid amount'
  }
  checkAmount('admissionFee')
  checkAmount('monthlyFee')

  return errors
}

const digits = (v: string) => v.replace(/\D/g, '')

/** Form strings → stored student record. Phones are normalised to "01712 345 678". */
export function formToStudent(form: AdmissionForm, photo?: string): NewStudent {
  const phone = (v: string) => (v ? digits(v).replace(/^(\d{5})(\d{3})(\d{3})$/, '$1 $2 $3') : '')
  return {
    name: form.studentName.trim(),
    photo,
    className: form.className,
    subjects: form.subjects,
    classTime: form.classTime,
    school: form.school.trim(),
    dateOfBirth: form.dateOfBirth,
    gender: form.gender,
    religion: form.religion,
    bloodGroup: form.bloodGroup,
    phone: phone(form.phone),
    whatsapp: phone(form.whatsapp),
    presentAddress: form.presentAddress.trim(),
    permanentAddress: form.permanentAddress.trim(),
    guardianName: form.guardianName.trim(),
    guardianPhone1: phone(form.guardianPhone1),
    guardianPhone2: phone(form.guardianPhone2),
    admissionFee: Number(digits(form.admissionFee) || 0),
    monthlyFee: Number(digits(form.monthlyFee) || 0),
    admissionDate: form.admissionDate,
    referredBy: form.referredBy,
    course: form.course,
    courseClass: form.courseClass,
  }
}

export function studentToForm(s: Student): AdmissionForm {
  return {
    registrationId: s.id,
    className: s.className,
    subjects: s.subjects,
    classTime: s.classTime,
    studentName: s.name,
    school: s.school,
    dateOfBirth: s.dateOfBirth,
    gender: s.gender,
    religion: s.religion,
    bloodGroup: s.bloodGroup,
    phone: s.phone,
    whatsapp: s.whatsapp,
    whatsappSameAsPhone: s.phone === s.whatsapp,
    presentAddress: s.presentAddress,
    permanentAddress: s.permanentAddress,
    permanentSameAsPresent: s.presentAddress === s.permanentAddress,
    guardianName: s.guardianName,
    guardianPhone1: s.guardianPhone1,
    guardianPhone2: s.guardianPhone2,
    admissionFee: String(s.admissionFee),
    admissionDate: s.admissionDate,
    monthlyFee: String(s.monthlyFee),
    referredBy: s.referredBy,
    course: s.course,
    courseClass: s.courseClass,
    paymentMethod: 'Cash',
  }
}

