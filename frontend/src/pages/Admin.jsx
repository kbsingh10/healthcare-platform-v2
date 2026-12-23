import { useCallback, useEffect, useState } from 'react';
import { api, STATUSES } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const STAT_CARDS = [
  ['total_doctors', 'Registered doctors'],
  ['total_appointments', 'Total appointments'],
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['cancelled', 'Cancelled'],
  ['completed', 'Completed'],
];

export default function Admin() {
  const [stats, setStats] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, a, d] = await Promise.all([api.stats(), api.appointments(), api.doctors()]);
      setStats(s);
      setAppointments(a);
      setDoctors(d);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function changeStatus(id, status) {
    setNotice('');
    try {
      await api.setStatus(id, status);
      setNotice(`Appointment #${id} marked ${status}.`);
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="container page">
      <h1>Admin Dashboard</h1>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}

      {stats && (
        <div className="grid grid-stats">
          {STAT_CARDS.map(([key, label]) => (
            <div key={key} className="card stat">
              <span className="stat-value">{stats[key]}</span>
              <span className="muted">{label}</span>
            </div>
          ))}
        </div>
      )}

      <h2>Recent appointments</h2>
      {appointments.length === 0 ? (
        <p className="empty">No appointments yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>ID</th><th>Patient</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th><th>Update status</th></tr>
            </thead>
            <tbody>
              {appointments.slice(0, 15).map(a => (
                <tr key={a.id}>
                  <td data-label="ID">#{a.id}</td>
                  <td data-label="Patient">{a.patient_name}</td>
                  <td data-label="Doctor">{a.doctor_name}</td>
                  <td data-label="Date">{a.date}</td>
                  <td data-label="Time">{a.time}</td>
                  <td data-label="Status"><StatusBadge status={a.status} /></td>
                  <td data-label="Update status">
                    <select
                      value={a.status}
                      aria-label={`Update status of appointment ${a.id}`}
                      onChange={e => changeStatus(a.id, e.target.value)}
                    >
                      {STATUSES.map(s => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Doctor availability</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Doctor</th><th>Specialization</th><th>Days</th><th>Slots</th><th>Status</th></tr>
          </thead>
          <tbody>
            {doctors.map(d => (
              <tr key={d.id}>
                <td data-label="Doctor">{d.name}</td>
                <td data-label="Specialization">{d.specialization}</td>
                <td data-label="Days">{d.available_days.join(', ')}</td>
                <td data-label="Slots">{d.time_slots.length}</td>
                <td data-label="Status">
                  <span className={`badge ${d.availability === 'Available' ? 'badge-ok' : 'badge-off'}`}>{d.availability}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
