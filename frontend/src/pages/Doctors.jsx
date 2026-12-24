import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, todayISO } from '../api.js';
import DoctorCard from '../components/DoctorCard.jsx';

function DoctorModal({ doctor, onClose }) {
  const [date, setDate] = useState(todayISO());
  const [slots, setSlots] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.doctor(doctor.id, date)
      .then(d => { if (active) { setSlots(d.slots_for_date); setError(''); } })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [doctor.id, date]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label={doctor.name} onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h2>{doctor.name}</h2>
        <p className="spec">{doctor.specialization}</p>
        <dl className="details">
          <dt>Doctor ID</dt><dd>{doctor.id}</dd>
          <dt>Experience</dt><dd>{doctor.experience} years</dd>
          <dt>Consultation fee</dt><dd>NPR {doctor.consultation_fee.toLocaleString()}</dd>
          <dt>Available days</dt><dd>{doctor.available_days.join(', ')}</dd>
          <dt>Status</dt><dd>{doctor.availability}</dd>
        </dl>

        <h3>Available slots</h3>
        <label className="field-inline">
          Date
          <input type="date" min={todayISO()} value={date} onChange={e => setDate(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        {slots && (
          slots.available.length ? (
            <div className="slots">
              {slots.available.map(t => (
                <Link key={t} className="slot" to={`/book?doctor=${doctor.id}&date=${slots.date}&time=${t}`}>{t}</Link>
              ))}
            </div>
          ) : (
            <p className="muted">No slots available on this date.</p>
          )
        )}
      </div>
    </div>
  );
}

export default function Doctors() {
  const [params] = useSearchParams();
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState(params.get('specialization') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api.doctors({ search })
        .then(d => { if (active) { setDoctors(d); setError(''); } })
        .catch(e => { if (active) setError(e.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [search]);

  return (
    <section className="container page">
      <h1>Our Doctors</h1>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by specialization or name (e.g. Cardiology)"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Search doctors"
        />
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading doctors…</p>}
      {!loading && !error && doctors.length === 0 && <p className="empty">No doctors match “{search}”.</p>}

      <div className="grid grid-3">
        {doctors.map(d => <DoctorCard key={d.id} doctor={d} onDetails={setSelected} />)}
      </div>

      {selected && <DoctorModal doctor={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
