import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError, todayISO } from '../api.js';
import { useAuth } from '../auth.jsx';

const EMPTY = {
  patient_name: '',
  email: '',
  phone: '',
  department: '',
  doctor_id: '',
  appointment_date: '',
  appointment_time: '',
  reason: '',
};

function validate(f) {
  const e = {};
  if (f.patient_name.trim().length < 2) e.patient_name = 'Please enter your full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!/^[+()\-\d\s]{7,20}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number';
  if (!f.doctor_id) e.doctor_id = 'Select a doctor';
  if (!f.appointment_date) e.appointment_date = 'Select a date';
  else if (f.appointment_date < todayISO()) e.appointment_date = 'Past dates are not allowed';
  if (!f.appointment_time) e.appointment_time = 'Select a time slot';
  if (f.reason.trim().length < 3) e.reason = 'Please describe the reason for your visit';
  return e;
}

export default function BookAppointment() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const profile = { patient_name: user.name, email: user.email, phone: user.phone };
  const [doctors, setDoctors] = useState([]);
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    ...profile,
    doctor_id: params.get('doctor') || '',
    appointment_date: params.get('date') || '',
    appointment_time: params.get('time') || '',
  }));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [slots, setSlots] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    api.doctors().then(setDoctors).catch(e => setServerError(e.message));
  }, []);

  // Pre-select the department when arriving with ?doctor=ID
  useEffect(() => {
    if (!form.doctor_id || form.department || !doctors.length) return;
    const d = doctors.find(x => String(x.id) === String(form.doctor_id));
    if (d) setForm(f => ({ ...f, department: d.specialization }));
  }, [doctors, form.doctor_id, form.department]);

  const departments = useMemo(() => [...new Set(doctors.map(d => d.specialization))].sort(), [doctors]);
  const bookable = useMemo(
    () => doctors.filter(d => d.availability === 'Available' && (!form.department || d.specialization === form.department)),
    [doctors, form.department],
  );
  const doctor = doctors.find(d => String(d.id) === String(form.doctor_id));

  // Load free slots whenever doctor/date change
  useEffect(() => {
    if (!form.doctor_id || !form.appointment_date) { setSlots(null); return; }
    let active = true;
    api.doctor(form.doctor_id, form.appointment_date)
      .then(d => { if (active) setSlots(d.slots_for_date); })
      .catch(() => { if (active) setSlots(null); });
    return () => { active = false; };
  }, [form.doctor_id, form.appointment_date]);

  const set = (key, value) => {
    setForm(f => {
      const next = { ...f, [key]: value };
      if (key === 'department') next.doctor_id = '';
      if (key === 'department' || key === 'doctor_id' || key === 'appointment_date') next.appointment_time = '';
      return next;
    });
    setErrors(e => ({ ...e, [key]: undefined }));
    setServerError('');
  };

  async function submit(ev) {
    ev.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;

    setSubmitting(true);
    setServerError('');
    try {
      const res = await api.book({
        patient_name: form.patient_name.trim(),
        phone: form.phone.trim(),
        doctor_id: Number(form.doctor_id),
        appointment_date: form.appointment_date,
        appointment_time: form.appointment_time,
        reason: form.reason.trim(),
      });
      setConfirmation(res.appointment);
    } catch (err) {
      if (err instanceof ApiError && err.details && Object.keys(err.details).length) {
        setErrors(err.details);
      }
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    return (
      <section className="container page narrow">
        <div className="card confirm">
          <h1>✅ Appointment booked</h1>
          <p>Your appointment has been saved and is awaiting confirmation. A confirmation email is on its way to {confirmation.patient_email}.</p>
          <dl className="details">
            <dt>Appointment ID</dt><dd>#{confirmation.id}</dd>
            <dt>Patient</dt><dd>{confirmation.patient_name}</dd>
            <dt>Doctor</dt><dd>{confirmation.doctor_name} ({confirmation.specialization})</dd>
            <dt>Date</dt><dd>{confirmation.date}</dd>
            <dt>Time</dt><dd>{confirmation.time}</dd>
            <dt>Status</dt><dd>{confirmation.status}</dd>
          </dl>
          <div className="card-actions">
            <Link className="btn" to="/my-appointments">View my appointments</Link>
            <button className="btn btn-outline" onClick={() => { setConfirmation(null); setForm({ ...EMPTY, ...profile }); }}>Book another</button>
          </div>
        </div>
      </section>
    );
  }

  const field = (key, label, input) => (
    <div className={`field ${errors[key] ? 'has-error' : ''}`}>
      <label htmlFor={key}>{label}</label>
      {input}
      {errors[key] && <span className="error" role="alert">{errors[key]}</span>}
    </div>
  );

  return (
    <section className="container page narrow">
      <h1>Book an Appointment</h1>
      {serverError && <div className="alert alert-error" role="alert">{serverError}</div>}

      <form className="card form" onSubmit={submit} noValidate>
        <div className="form-row">
          {field('patient_name', 'Patient name *',
            <input id="patient_name" value={form.patient_name} onChange={e => set('patient_name', e.target.value)} autoComplete="name" />)}
          {field('email', 'Email address *',
            <input id="email" type="email" value={form.email} readOnly title="Confirmation emails go to your account address" />)}
        </div>
        <div className="form-row">
          {field('phone', 'Phone number *',
            <input id="phone" type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" />)}
          {field('department', 'Department / specialization',
            <select id="department" value={form.department} onChange={e => set('department', e.target.value)}>
              <option value="">All departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>)}
        </div>
        <div className="form-row">
          {field('doctor_id', 'Doctor *',
            <select id="doctor_id" value={form.doctor_id} onChange={e => set('doctor_id', e.target.value)}>
              <option value="">Select a doctor</option>
              {bookable.map(d => <option key={d.id} value={d.id}>{d.name} — {d.specialization}</option>)}
            </select>)}
          {field('appointment_date', 'Appointment date *',
            <input id="appointment_date" type="date" min={todayISO()} value={form.appointment_date} onChange={e => set('appointment_date', e.target.value)} />)}
        </div>

        {field('appointment_time', 'Appointment time *',
          slots ? (
            slots.available.length ? (
              <div className="slots" role="radiogroup" aria-label="Available time slots">
                {slots.available.map(t => (
                  <button
                    type="button"
                    key={t}
                    role="radio"
                    aria-checked={form.appointment_time === t}
                    className={`slot ${form.appointment_time === t ? 'selected' : ''}`}
                    onClick={() => set('appointment_time', t)}
                  >{t}</button>
                ))}
              </div>
            ) : (
              <p className="muted">
                No slots free on this date{doctor ? ` (${doctor.name} works ${doctor.available_days.join(', ')})` : ''}. Try another date.
              </p>
            )
          ) : (
            <p className="muted">Choose a doctor and date to see available time slots.</p>
          ))}

        {field('reason', 'Reason for appointment *',
          <textarea id="reason" rows="3" value={form.reason} onChange={e => set('reason', e.target.value)} />)}

        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
    </section>
  );
}
