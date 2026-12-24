import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, STATUSES } from '../api.js';
import { useAuth } from '../auth.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function MyAppointments() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('email') || '');
  const [notice, setNotice] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    return api.appointments({ search: search.trim(), date, status })
      .then(data => { setRows(data); setError(''); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [search, date, status]);

  // Fetches fresh data from the API on every visit, so a new booking always appears.
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function cancel(a) {
    if (!window.confirm(`Cancel your appointment with ${a.doctor_name} on ${a.date} at ${a.time}?`)) return;
    setNotice(''); setError('');
    try {
      await api.cancel(a.id);
      setNotice(`Appointment #${a.id} was cancelled. A confirmation email has been sent.`);
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  const cancellable = a => !isAdmin && ['Pending', 'Confirmed'].includes(a.status)
    && new Date(`${a.date}T${a.time}`) > new Date();

  const filtered = Boolean(search.trim() || date || status);

  return (
    <section className="container page">
      <h1>{isAdmin ? 'All Appointments' : 'My Appointments'}</h1>
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}

      <div className="toolbar filters">
        <input
          type="search"
          placeholder="Search by patient name or email"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Search by patient name or email"
        />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Filter by date" />
        <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s}>{s}</option>)}
        </select>
        {filtered && (
          <button className="btn btn-outline" onClick={() => { setSearch(''); setDate(''); setStatus(''); }}>
            Clear
          </button>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading appointments…</p>}

      {!loading && !error && rows.length === 0 && (
        <div className="empty">
          <p>{filtered ? 'No appointments match your search.' : 'No appointments exist yet.'}</p>
          <Link className="btn" to="/book">Book an appointment</Link>
        </div>
      )}

      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Appointment ID</th><th>Patient Name</th><th>Doctor</th>
                <th>Specialization</th><th>Date</th><th>Time</th><th>Status</th>{!isAdmin && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map(a => (
                <tr key={a.id}>
                  <td data-label="Appointment ID">#{a.id}</td>
                  <td data-label="Patient Name">{a.patient_name}<br /><small className="muted">{a.patient_email}</small></td>
                  <td data-label="Doctor">{a.doctor_name}</td>
                  <td data-label="Specialization">{a.specialization}</td>
                  <td data-label="Date">{a.date}</td>
                  <td data-label="Time">{a.time}</td>
                  <td data-label="Status"><StatusBadge status={a.status} /></td>
                  {!isAdmin && (
                    <td data-label="Action">
                      {cancellable(a)
                        ? <button className="btn btn-danger btn-sm" onClick={() => cancel(a)}>Cancel</button>
                        : <span className="muted">—</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
