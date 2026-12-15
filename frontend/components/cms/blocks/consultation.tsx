// components/cms/blocks/consultation.tsx
//
// Consultation page (/consultation) as CMS blocks — Admin → Website CMS →
// Consultation. The booking flow (details → date & time → confirm → pay)
// is unchanged; every piece of text on it is editable. Price, free days,
// availability and time slots still come from Consultation settings.
import React, { useEffect, useState } from "react";
import { CheckCircle, XCircle, User, Mail, Phone, BookOpen, MessageSquare, Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import type { Course } from "@/lib/types";
import { formatMoney } from "@/lib/format";
import { f } from "@/lib/cms/fields";
import type { BlockDefinition } from "@/lib/cms/blockTypes";

const BRAND = "#4A3AFF";
const PAGES = ["consultation"];

/** The server only accepts these consultation types. */
const TYPE_VALUES = ["course_guidance", "career_advice", "technical_support", "renewal", "general"] as const;

const fill = (t: string, vars: Record<string, string>) => String(t ?? "").replace(/\{([a-z_]+)\}/g, (m, k) => (k in vars ? vars[k] : m));

export function ConsultationStyles() {
  return (
    <style>{`

          .consult-page { font-family: 'DM Sans', sans-serif; }

          .consult-hero {
            background: var(--page-bg);
            position: relative;
            overflow: hidden;
          }
          .consult-hero::before {
            content: '';
            position: absolute;
            inset: 0;
            background: radial-gradient(ellipse 60% 50% at 50% 0%, rgba(74,58,255,0.18) 0%, transparent 70%);
          }
          .consult-hero::after {
            content: '';
            position: absolute;
            top: -100px; right: -100px;
            width: 500px; height: 500px;
            background: radial-gradient(circle, rgba(74,58,255,0.08) 0%, transparent 70%);
            border-radius: 50%;
          }

          .card-glass {
            background: var(--surface);
            border: 1px solid var(--border-subtle);
            backdrop-filter: blur(20px);
            border-radius: 2rem 0.75rem 2rem 0.75rem;
          }

          .step-indicator { display: flex; align-items: center; gap: 0; margin-bottom: 2.5rem; }
          .step-dot {
            width: 32px; height: 32px;
            border-radius: 50%;
            display: flex; align-items: center; justify-content: center;
            font-size: 0.8rem; font-weight: 700;
            font-family: 'Syne', sans-serif;
            transition: all 0.3s ease;
            position: relative; z-index: 1;
          }
          .step-dot.done { background: ${BRAND}; color: white; }
          .step-dot.active { background: ${BRAND}; color: white; box-shadow: 0 0 0 4px rgba(74,58,255,0.2); }
          .step-dot.pending { background: var(--surface-alt); color: var(--text-muted); border: 1px solid var(--border-subtle); }
          .step-line { flex: 1; height: 1px; background: var(--border-subtle); }
          .step-line.done { background: ${BRAND}; }

          .field-label {
            font-size: 0.7rem; letter-spacing: 0.1em;
            text-transform: uppercase; color: var(--text-muted);
            margin-bottom: 0.5rem; display: block;
            font-family: 'Syne', sans-serif;
          }
          .field-input {
            width: 100%;
            background: var(--surface-alt);
            border: 1px solid var(--border-subtle);
            border-radius: 0.75rem;
            padding: 0.75rem 1rem;
            color: var(--text-primary);
            font-size: 0.9rem;
            font-family: 'DM Sans', sans-serif;
            outline: none;
            transition: border-color 0.2s, box-shadow 0.2s;
          }
          .field-input:focus { border-color: ${BRAND}; box-shadow: 0 0 0 3px rgba(74,58,255,0.15); }
          .field-input::placeholder { color: var(--text-muted); }
          .field-input option { background: var(--surface); color: var(--text-primary); }
          /*
            Fields with a leading icon (name/email/phone/course/message) need
            extra left padding so typed text and placeholders clear the icon
            instead of running under it. This is a dedicated class (rather
            than Tailwind's pl-9 utility) so it always wins the cascade over
            .field-input's own "padding: 0.75rem 1rem" shorthand, regardless
            of style injection order — same specificity + later utility
            classes were being silently overridden on some loads, which is
            what caused the overlap.
          */
          .field-input.has-icon { padding-left: 2.5rem; }

          .type-card {
            border: 1px solid var(--border-subtle);
            border-radius: 1rem 0.5rem 1rem 0.5rem;
            padding: 1rem;
            cursor: pointer;
            transition: all 0.2s ease;
            background: var(--surface-alt);
          }
          .type-card:hover { border-color: rgba(74,58,255,0.4); background: rgba(74,58,255,0.05); }
          .type-card.selected { border-color: ${BRAND}; background: rgba(74,58,255,0.1); box-shadow: 0 0 0 1px ${BRAND}; }

          .calendar-wrap { user-select: none; }
          .cal-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
          .cal-nav { width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--border-subtle); background: transparent; color: var(--text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; }
          .cal-nav:hover { background: rgba(74,58,255,0.2); border-color: ${BRAND}; color: white; }
          .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
          .cal-day-name { text-align: center; font-size: 0.7rem; color: var(--text-muted); padding: 4px 0; font-family: 'Syne', sans-serif; text-transform: uppercase; letter-spacing: 0.05em; }
          .cal-day {
            aspect-ratio: 1; display: flex; align-items: center; justify-content: center;
            border-radius: 0.5rem; font-size: 0.875rem; cursor: pointer;
            transition: all 0.15s ease; color: var(--text-secondary);
          }
          .cal-day:hover:not(.disabled):not(.empty) { background: rgba(74,58,255,0.2); color: white; }
          .cal-day.selected { background: ${BRAND}; color: white; font-weight: 700; }
          .cal-day.today:not(.selected) { border: 1px solid rgba(74,58,255,0.4); color: ${BRAND}; }
          .cal-day.disabled { opacity: 0.25; cursor: not-allowed; }
          .cal-day.empty { cursor: default; }
          .cal-day.free-day:not(.selected) { border: 1px solid rgba(34,197,94,0.5); color: #4ade80; }
          .cal-day.free-day.selected { background: #16a34a; box-shadow: 0 0 0 4px rgba(34,197,94,0.2); }

          .time-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
          @media (min-width: 640px) { .time-grid { grid-template-columns: repeat(4, 1fr); } }
          .time-slot {
            padding: 0.5rem; border-radius: 0.5rem; text-align: center;
            font-size: 0.8rem; cursor: pointer; transition: all 0.15s;
            border: 1px solid var(--border-subtle); color: var(--text-secondary);
            background: var(--surface-alt);
          }
          .time-slot:hover:not(.booked) { border-color: ${BRAND}; color: white; background: rgba(74,58,255,0.1); }
          .time-slot.selected { background: ${BRAND}; color: white; border-color: ${BRAND}; font-weight: 600; }
          .time-slot.booked { opacity: 0.25; cursor: not-allowed; text-decoration: line-through; }

          .primary-btn {
            background: ${BRAND}; color: white; font-weight: 600;
            padding: 0.85rem 2rem; border-radius: 2rem 0.75rem 2rem 0.75rem;
            transition: all 0.3s ease; font-family: 'DM Sans', sans-serif;
            font-size: 0.9rem; letter-spacing: 0.02em;
          }
          .primary-btn:hover:not(:disabled) { background: #3628e0; box-shadow: 0 0 28px rgba(74,58,255,0.4); transform: translateY(-1px); }
          .primary-btn:disabled { opacity: 0.5; cursor: not-allowed; }

          .ghost-btn {
            color: var(--text-secondary); font-weight: 500;
            padding: 0.85rem 1.5rem; border-radius: 0.75rem;
            transition: all 0.2s ease; font-size: 0.9rem;
            border: 1px solid var(--border-subtle);
          }
          .ghost-btn:hover { color: var(--text-primary); border-color: var(--border-strong); }

          .confirm-row { display: flex; justify-content: space-between; align-items: flex-start; padding: 0.875rem 0; border-bottom: 1px solid var(--border-subtle); }
          .confirm-row:last-child { border-bottom: none; }

          .success-circle {
            width: 80px; height: 80px; border-radius: 50%;
            background: rgba(74,58,255,0.15); border: 2px solid ${BRAND};
            display: flex; align-items: center; justify-content: center;
            margin: 0 auto 1.5rem;
            animation: pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
          }
          @keyframes pop { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }

          .toast {
            position: fixed; top: 5.5rem; right: 1rem; z-index: 60;
            max-width: 22rem; animation: slideIn 0.3s ease both;
          }
          @keyframes slideIn { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: translateX(0); } }
        `}</style>
  );
}

// ─── Hero ─────────────────────────────────────────────────────────────────────

export interface ConsultationHeroData {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export function ConsultationHero({ data }: { data: ConsultationHeroData }) {
  return (
    <>
      <ConsultationStyles />
      <div className="consult-hero consult-page pt-28 pb-16 px-4">
        <div className="max-w-7xl mx-auto relative z-10 text-center">
          {data.eyebrow && (
            <p className="text-xs tracking-widest uppercase mb-3" style={{ color: BRAND, fontFamily: "Syne, sans-serif" }}>{data.eyebrow}</p>
          )}
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-4" style={{ fontFamily: "Syne, sans-serif" }}>
            {data.title}
          </h1>
          {data.subtitle && <p className="text-gray-400 text-lg max-w-xl mx-auto leading-relaxed">{data.subtitle}</p>}
        </div>
      </div>
    </>
  );
}

// ─── Booking flow ─────────────────────────────────────────────────────────────

export interface ConsultationBookingData {
  detailsTitle: string; detailsSubtitle: string;
  nameLabel: string; namePlaceholder: string;
  emailLabel: string; emailPlaceholder: string;
  phoneLabel: string; phonePlaceholder: string;
  courseLabel: string; coursePlaceholder: string; coursesLoading: string; notEnrolledOption: string; otherOption: string;
  typeLabel: string;
  types: { value: string; label: string; desc: string; hidden?: boolean }[];
  messageLabel: string; messagePlaceholder: string;
  continueButton: string;
  errRequired: string; errEmail: string; errDateTime: string; errPayment: string;
  dateTitle: string; dateSubtitle: string; timesLabel: string; loadingTimes: string; noTimes: string;
  freeDayNote: string; freeDayTooltip: string;
  backButton: string; reviewButton: string;
  confirmTitle: string; confirmSubtitle: string;
  rowName: string; rowEmail: string; rowPhone: string; rowCourse: string; rowType: string; rowDate: string; rowTime: string; rowFee: string; rowMessage: string;
  freeLabel: string; loadingLabel: string;
  freeConfirmNote: string; paidConfirmNote: string;
  confirmingLabel: string; redirectingLabel: string; freeConfirmButton: string; payButton: string;
  successTitle: string; successIntro: string; successEmailNote: string; successFollowUp: string; bookAnotherButton: string;
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDayOfMonth(year: number, month: number) {
  return new Date(year, month, 1).getDay();
}

export function ConsultationBooking({ data: t }: { data: ConsultationBookingData }) {
  const { user } = useAuth();
  const today = new Date();
  const TYPES = (t.types ?? []).filter((x) => x && !x.hidden && (TYPE_VALUES as readonly string[]).includes(x.value));
  const [step, setStep] = useState(1); // 1: details, 2: pick date/time, 3: confirm, 4: success
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [pricing, setPricing] = useState<{ currency: string; amount: number } | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [freeDays, setFreeDays] = useState<string[]>([]);
  const [schedule, setSchedule] = useState<{ recurring: { days: string; hours: string }[]; one_off: { date: string; label: string; hours: string }[]; active_weekdays: number[]; text: string } | null>(null);

useEffect(() => {
  const fetchPricing = async () => {
    setPricingLoading(true);
    try {
      const res = await api.consultations.getPricing();
      setPricing({ currency: res.currency, amount: res.amount });
    } catch {
      setPricing(null);
    } finally {
      setPricingLoading(false);
    }
  };
  fetchPricing();
}, []);

useEffect(() => {
  const fetchCourses = async () => {
    try {
      const data = await api.courses.getAll();
      setCourses(data);
    } catch {
      setCourses([]);
    } finally {
      setCoursesLoading(false);
    }
  };
  fetchCourses();
}, []);

useEffect(() => {
  const fetchFreeDays = async () => {
    try {
      const res = await api.consultations.getFreeDays();
      setFreeDays(res.free_days || []);
    } catch {
      setFreeDays([]);
    }
  };
  fetchFreeDays();
}, []);

useEffect(() => {
  const fetchSchedule = async () => {
    try {
      const res = await api.consultations.getSchedule('learnexity');
      setSchedule(res);
    } catch {
      setSchedule(null);
    }
  };
  fetchSchedule();
}, []);

const formatPrice = () => {
  if (!pricing) return '';
  return formatMoney(pricing.amount, pricing.currency);
};

const isFreeDay = (date: string) => freeDays.includes(date);

  const [form, setForm] = useState({
    full_name: user?.name || '',
    email: user?.email || '',
    phone: '',
    consultation_type: '',
    course: '',
    message: '',
  });

  useEffect(() => {
    if (user) {
      setForm(prev => ({ ...prev, full_name: user.name || '', email: user.email || '' }));
    }
  }, [user]);

  useEffect(() => {
    if (selectedDate) fetchAvailableSlots(selectedDate);
    else setAvailableSlots([]);
  }, [selectedDate]);

  const fetchAvailableSlots = async (date: string) => {
    setSlotsLoading(true);
    try {
      const res = await api.consultations.getAvailableSlots(date, 'learnexity');
      setAvailableSlots(res.slots || []);
    } catch {
      setAvailableSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleNext = () => {
    if (step === 1) {
      if (!form.full_name || !form.email || !form.consultation_type) {
        setError(t.errRequired);
        return;
      }
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(form.email)) { setError(t.errEmail); return; }
    }
    if (step === 2) {
      if (!selectedDate || !selectedTime) { setError(t.errDateTime); return; }
    }
    setError('');
    setStep(s => s + 1);
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.consultations.initiate({
        ...form,
        preferred_date: selectedDate,
        preferred_time: selectedTime,
      });
      if (res.is_free) {
        // Free day — booking is already confirmed, no payment needed.
        setLoading(false);
        setStep(4);
        return;
      }
      window.location.href = res.checkout_url!; // off to Stripe/Paystack
    } catch (err: any) {
      setError(err?.response?.data?.message || t.errPayment);
      setLoading(false);
    }
  };

  const monthName = new Date(calYear, calMonth).toLocaleString('default', { month: 'long' });
  const daysInMonth = getDaysInMonth(calYear, calMonth);
  const firstDay = getFirstDayOfMonth(calYear, calMonth);
  const prevMonth = () => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); };
  const nextMonth = () => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); };

  const isDateDisabled = (day: number) => {
    const d = new Date(calYear, calMonth, day);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    if (d < t) return true;
    const dateStr = formatDate(day);
    const isOneOff = schedule?.one_off.some(o => o.date === dateStr);
    if (isOneOff) return false;
    const activeWeekdays = schedule?.active_weekdays ?? [1, 2, 3, 4, 5];
    return !activeWeekdays.includes(d.getDay());
  };
  const formatDate = (day: number) => `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return (
    <>
      <ConsultationStyles />
        {error && (
        <div className="toast">
          <div className="flex items-center gap-3 p-4 rounded-xl shadow-2xl bg-red-600 text-white">
            <XCircle size={20} />
            <span className="text-sm font-medium">{error}</span>
          </div>
        </div>
      )}

      {/* Form card */}
      <div className="consult-page pb-20 px-4" style={{ background: 'var(--page-bg)' }}>
        <div className="max-w-6xl mx-auto -mt-6">
          <div className="card-glass p-8 md:p-10">

            {/* Step indicators */}
            {step < 4 && (
              <div className="step-indicator">
                {[1, 2, 3].map((s, i) => (
                  <React.Fragment key={s}>
                    <div className={`step-dot ${step > s ? 'done' : step === s ? 'active' : 'pending'}`}>
                      {step > s ? '✓' : s}
                    </div>
                    {i < 2 && <div className={`step-line ${step > s ? 'done' : ''}`} />}
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* ── Step 1: Details ── */}
            {step === 1 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>{t.detailsTitle}</h2>
                <p className="text-sm text-gray-500 mb-6">{t.detailsSubtitle}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                  <div>
                    <label className="field-label">{t.nameLabel}</label>
                    <div className="relative">
                      <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                      <input name="full_name" value={form.full_name} onChange={handleChange}
                        placeholder={t.namePlaceholder} className="field-input has-icon" />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">{t.emailLabel}</label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                      <input name="email" type="email" value={form.email} onChange={handleChange}
                        placeholder={t.emailPlaceholder} className="field-input has-icon" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                  <div>
                    <label className="field-label">{t.phoneLabel}</label>
                    <div className="relative">
                      <Phone size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                      <input name="phone" value={form.phone} onChange={handleChange}
                        placeholder={t.phonePlaceholder} className="field-input has-icon" />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">{t.courseLabel}</label>
                    <div className="relative">
                      <BookOpen size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                      <select name="course" value={form.course} onChange={handleChange} className="field-input has-icon appearance-none">
                        <option value="">{t.coursePlaceholder}</option>
                        {coursesLoading && <option disabled>{t.coursesLoading}</option>}
                        {courses.map(c => (
                          <option key={c.course_id} value={c.title}>{c.title}</option>
                        ))}
                        <option value={t.notEnrolledOption}>{t.notEnrolledOption}</option>
                        <option value={t.otherOption}>{t.otherOption}</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="mb-6">
                  <label className="field-label">{t.typeLabel}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {TYPES.map(ty => (
                      <div key={ty.value}
                        className={`type-card ${form.consultation_type === ty.value ? 'selected' : ''}`}
                        onClick={() => { setForm(p => ({ ...p, consultation_type: ty.value })); setError(''); }}>
                        <p className="text-sm font-semibold text-white mb-0.5">{ty.label}</p>
                        <p className="text-xs text-gray-500">{ty.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mb-7">
                  <label className="field-label">{t.messageLabel}</label>
                  <div className="relative">
                    <MessageSquare size={14} className="absolute left-3.5 top-3.5 text-gray-500 pointer-events-none" />
                    <textarea name="message" value={form.message} onChange={handleChange}
                      placeholder={t.messagePlaceholder}
                      rows={3} className="field-input has-icon resize-none" />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button onClick={handleNext} className="primary-btn">
                    {t.continueButton}
                  </button>
                </div>
              </div>
            )}

            {/* ── Step 2: Date & Time ── */}
            {step === 2 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>{t.dateTitle}</h2>
                <p className="text-sm text-gray-500 mb-2">{t.dateSubtitle}</p>
                {schedule && (
                  <div className="mb-6 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium" style={{ background: 'rgba(74,58,255,0.1)', color: BRAND, border: '1px solid rgba(74,58,255,0.25)' }}>
                    <Calendar size={12} />
                    {schedule.text}
                  </div>
                )}

                <div className="calendar-wrap mb-6">
                  <div className="cal-header">
                    <button className="cal-nav" onClick={prevMonth}><ChevronLeft size={14} /></button>
                    <span className="text-white font-semibold" style={{ fontFamily: 'Syne, sans-serif' }}>{monthName} {calYear}</span>
                    <button className="cal-nav" onClick={nextMonth}><ChevronRight size={14} /></button>
                  </div>
                  <div className="cal-grid mb-1">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                      <div key={d} className="cal-day-name">{d}</div>
                    ))}
                  </div>
                  <div className="cal-grid">
                    {Array.from({ length: firstDay }).map((_, i) => (
                      <div key={`e${i}`} className="cal-day empty" />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const day = i + 1;
                      const dateStr = formatDate(day);
                      const isToday = day === today.getDate() && calMonth === today.getMonth() && calYear === today.getFullYear();
                      const disabled = isDateDisabled(day);
                      const free = isFreeDay(dateStr);
                      return (
                        <div key={day}
                          className={`cal-day ${disabled ? 'disabled' : ''} ${selectedDate === dateStr ? 'selected' : ''} ${isToday && selectedDate !== dateStr ? 'today' : ''} ${free ? 'free-day' : ''}`}
                          title={free ? t.freeDayTooltip : undefined}
                          onClick={() => { if (!disabled) { setSelectedDate(dateStr); setSelectedTime(''); } }}>
                          {day}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedDate && isFreeDay(selectedDate) && (
                  <div className="mb-5 px-4 py-3 rounded-xl flex items-center gap-2" style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)' }}>
                    <CheckCircle size={16} style={{ color: '#4ade80' }} />
                    <span className="text-sm" style={{ color: '#4ade80' }}>{t.freeDayNote}</span>
                  </div>
                )}

                {selectedDate && (
                  <div className="mb-7">
                    <p className="field-label mb-3">{t.timesLabel} — {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                    {slotsLoading ? (
                      <p className="text-sm text-gray-500">{t.loadingTimes}</p>
                    ) : availableSlots.length === 0 ? (
                      <p className="text-sm text-gray-500">{t.noTimes}</p>
                    ) : (
                      <div className="time-grid">
                        {availableSlots.map(slot => (
                          <div key={slot}
                            className={`time-slot ${selectedTime === slot ? 'selected' : ''}`}
                            onClick={() => setSelectedTime(slot)}>
                            {slot}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <button onClick={() => setStep(1)} className="ghost-btn">{t.backButton}</button>
                  <button onClick={handleNext} className="primary-btn">
                    {t.reviewButton}
                  </button>
                </div>
              </div>
            )}

            {/* ── Step 3: Confirm ── */}
            {step === 3 && (
              <div>
                <h2 className="text-xl font-bold text-white mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>{t.confirmTitle}</h2>
                <p className="text-sm text-gray-500 mb-6">{t.confirmSubtitle}</p>

                <div className="card-glass p-6 mb-7" style={{ borderRadius: '1.25rem 0.5rem 1.25rem 0.5rem' }}>
                  {[
                    [t.rowName, form.full_name],
                    [t.rowEmail, form.email],
                    [t.rowPhone, form.phone || '—'],
                    [t.rowCourse, form.course || '—'],
                    [t.rowType, TYPES.find(ty => ty.value === form.consultation_type)?.label || '—'],
                    [t.rowDate, new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })],
                    [t.rowTime, selectedTime],
                    [t.rowFee, isFreeDay(selectedDate) ? t.freeLabel : (pricingLoading ? t.loadingLabel : formatPrice())],
                    ...(form.message ? [[t.rowMessage, form.message] as [string, string]] : []),
                  ].map(([key, val]) => (
                    <div className="confirm-row" key={key}>
                      <span className="text-xs uppercase tracking-wider text-gray-500" style={{ fontFamily: 'Syne, sans-serif' }}>{key}</span>
                      <span className="text-sm text-white text-right max-w-xs" style={key === t.rowFee && isFreeDay(selectedDate) ? { color: '#4ade80', fontWeight: 700 } : undefined}>{val}</span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-gray-600 mb-6 text-center">
                  {isFreeDay(selectedDate)
                    ? t.freeConfirmNote
                    : fill(t.paidConfirmNote, { price: formatPrice() })}
                </p>

                <div className="flex justify-between items-center">
                  <button onClick={() => setStep(2)} className="ghost-btn">{t.backButton}</button>
                  <button onClick={handleSubmit} disabled={loading || (!isFreeDay(selectedDate) && pricingLoading)} className="primary-btn">
                    {loading
                      ? (isFreeDay(selectedDate) ? t.confirmingLabel : t.redirectingLabel)
                      : (isFreeDay(selectedDate) ? t.freeConfirmButton : fill(t.payButton, { price: formatPrice() }))}
                  </button>
                </div>
              </div>
            )}

            {/* ── Step 4: Success ── */}
            {step === 4 && (
              <div className="text-center py-4">
                <div className="success-circle">
                  <CheckCircle size={36} style={{ color: BRAND }} />
                </div>
                <h2 className="text-2xl font-bold text-white mb-3" style={{ fontFamily: 'Syne, sans-serif' }}>{t.successTitle}</h2>
                <p className="text-gray-400 mb-2">{t.successIntro}</p>
                <p className="text-white font-semibold mb-1">
                  {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
                <p style={{ color: BRAND }} className="font-bold text-lg mb-6">{selectedTime}</p>
                <p className="text-sm text-gray-500 mb-8">
                  {fill(t.successEmailNote, { email: form.email })}<br />
                  {t.successFollowUp}
                </p>
                <button
                  onClick={() => { setStep(1); setSelectedDate(''); setSelectedTime(''); setForm({ full_name: user?.name || '', email: user?.email || '', phone: '', consultation_type: '', course: '', message: '' }); }}
                  className="primary-btn mx-auto block"
                  style={{ maxWidth: '220px' }}>
                  {t.bookAnotherButton}
                </button>
              </div>
            )}

          </div>
        </div>
      </div>
    </>
  );
}

// ─── Block definitions ────────────────────────────────────────────────────────

const HERO_DEFAULTS: ConsultationHeroData = {
  eyebrow: "Free 30-Minute Session",
  title: "Book a Consultation",
  subtitle: "Get personalized guidance from our team — whether you're just starting out or already enrolled.",
};

const BOOKING_DEFAULTS: ConsultationBookingData = {
  detailsTitle: "Your Details",
  detailsSubtitle: "Tell us a bit about yourself and what you need.",
  nameLabel: "Full Name *",
  namePlaceholder: "John Doe",
  emailLabel: "Email Address *",
  emailPlaceholder: "you@example.com",
  phoneLabel: "Phone (optional)",
  phonePlaceholder: "+234 801 234 5678",
  courseLabel: "Course (if any)",
  coursePlaceholder: "Select a course…",
  coursesLoading: "Loading courses…",
  notEnrolledOption: "Not enrolled yet",
  otherOption: "Other",
  typeLabel: "Consultation Type *",
  types: [
    { value: "course_guidance", label: "Course Guidance", desc: "Help choosing the right course for your goals" },
    { value: "career_advice", label: "Career Advice", desc: "Career path planning and industry insights" },
    { value: "technical_support", label: "Technical Support", desc: "Help with technical challenges in your course" },
    { value: "renewal", label: "Renewal", desc: "Discuss course renewal or extension options" },
    { value: "general", label: "General Inquiry", desc: "Any other questions or discussions" },
  ],
  messageLabel: "Message (optional)",
  messagePlaceholder: "Tell us more about what you'd like to discuss…",
  continueButton: "Continue",
  errRequired: "Please fill in all required fields.",
  errEmail: "Please enter a valid email address.",
  errDateTime: "Please select a date and time.",
  errPayment: "Failed to start payment. Please try again.",
  dateTitle: "Pick a Date & Time",
  dateSubtitle: "Choose a slot that works for you.",
  timesLabel: "Available Times",
  loadingTimes: "Loading availability…",
  noTimes: "No times left on this date — please pick another.",
  freeDayNote: "This is a free consultation day — book any time slot, no payment required.",
  freeDayTooltip: "Free consultation day — no payment required",
  backButton: "← Back",
  reviewButton: "Review Booking →",
  confirmTitle: "Confirm Booking",
  confirmSubtitle: "Please review your details before confirming.",
  rowName: "Name",
  rowEmail: "Email",
  rowPhone: "Phone",
  rowCourse: "Course",
  rowType: "Type",
  rowDate: "Date",
  rowTime: "Time",
  rowFee: "Consultation Fee",
  rowMessage: "Message",
  freeLabel: "FREE",
  loadingLabel: "Loading…",
  freeConfirmNote: "This is a free consultation day — your booking will be confirmed instantly, no payment required.",
  paidConfirmNote: "You'll be redirected to a secure payment page to pay {price} before your booking is confirmed.",
  confirmingLabel: "Confirming…",
  redirectingLabel: "Redirecting…",
  freeConfirmButton: "Confirm Free Booking",
  payButton: "Pay {price} & Confirm",
  successTitle: "Booking Confirmed!",
  successIntro: "Your consultation has been scheduled for:",
  successEmailNote: "A confirmation has been sent to {email}.",
  successFollowUp: "Our team will follow up with a meeting link shortly.",
  bookAnotherButton: "Book Another",
};

const T = (key: string, label: string, help?: string) => f.text(key, label, help ? { help } : {});
const A = (key: string, label: string, help?: string) => f.textarea(key, label, { rows: 2, ...(help ? { help } : {}) });

export const consultationBlocks: BlockDefinition[] = [
  {
    type: "consultation.hero",
    label: "Consultation — heading",
    category: "Consultation",
    description: "Small label, big heading and intro line at the top of the booking page.",
    pages: PAGES,
    addable: false,
    fields: [T("eyebrow", "Small label"), T("title", "Heading"), A("subtitle", "Intro text")],
    defaults: HERO_DEFAULTS as any,
  },
  {
    type: "consultation.booking",
    label: "Consultation — booking form",
    category: "Consultation",
    description: "The 3-step booking form (details, date & time, confirm & pay). Prices, free days and times come from Consultation settings.",
    pages: PAGES,
    addable: false,
    fields: [
      f.section("Step 1 — your details", [
        T("detailsTitle", "Heading"), A("detailsSubtitle", "Text"),
        T("nameLabel", "Name label"), T("namePlaceholder", "Name example"),
        T("emailLabel", "Email label"), T("emailPlaceholder", "Email example"),
        T("phoneLabel", "Phone label"), T("phonePlaceholder", "Phone example"),
        T("courseLabel", "Course label"), T("coursePlaceholder", "Course — first option"), T("coursesLoading", "Course — loading"),
        T("notEnrolledOption", "Course — not enrolled option"), T("otherOption", "Course — other option"),
        T("typeLabel", "Consultation type label"),
        f.list("types", "Consultation types", [
          f.select("value", "Type", [
            { value: "course_guidance", label: "Course guidance" },
            { value: "career_advice", label: "Career advice" },
            { value: "technical_support", label: "Technical support" },
            { value: "renewal", label: "Renewal" },
            { value: "general", label: "General inquiry" },
          ], "Decides how the booking is filed — the wording is yours."),
          T("label", "Name"), A("desc", "Description"), f.bool("hidden", "Hide this option"),
        ], { itemLabelKey: "label", max: 5, itemDefaults: { value: "general", label: "", desc: "" } }),
        T("messageLabel", "Message label"), A("messagePlaceholder", "Message example"),
        T("continueButton", "Continue button"),
      ]),
      f.section("Step 2 — date & time", [
        T("dateTitle", "Heading"), A("dateSubtitle", "Text"), T("timesLabel", "Times label"),
        T("loadingTimes", "Loading times"), A("noTimes", "No times left"),
        A("freeDayNote", "Free day note"), T("freeDayTooltip", "Free day tooltip"),
        T("backButton", "Back button"), T("reviewButton", "Review button"),
      ]),
      f.section("Step 3 — confirm", [
        T("confirmTitle", "Heading"), A("confirmSubtitle", "Text"),
        T("rowName", "Row — name"), T("rowEmail", "Row — email"), T("rowPhone", "Row — phone"), T("rowCourse", "Row — course"),
        T("rowType", "Row — type"), T("rowDate", "Row — date"), T("rowTime", "Row — time"), T("rowFee", "Row — fee"), T("rowMessage", "Row — message"),
        T("freeLabel", "Free fee text"), T("loadingLabel", "Fee loading text"),
        A("freeConfirmNote", "Note (free day)"), A("paidConfirmNote", "Note (paid)", "{price} is replaced with the consultation price."),
        T("confirmingLabel", "Button while confirming"), T("redirectingLabel", "Button while redirecting"),
        T("freeConfirmButton", "Confirm button (free day)"), T("payButton", "Pay button", "{price} is replaced with the consultation price."),
      ]),
      f.section("Booked", [
        T("successTitle", "Heading"), T("successIntro", "Intro"), A("successEmailNote", "Email note", "{email} is replaced with their email address."),
        A("successFollowUp", "Follow-up note"), T("bookAnotherButton", "Book another button"),
      ]),
      f.section("Error messages", [
        T("errRequired", "Missing required fields"), T("errEmail", "Invalid email"), T("errDateTime", "No date/time picked"), T("errPayment", "Payment couldn't start"),
      ]),
    ],
    defaults: BOOKING_DEFAULTS as any,
  },
];
