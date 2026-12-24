import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.departments()
      .then(setDepartments)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="container page">
      <h1>Departments</h1>
      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading departments…</p>}
      <div className="grid grid-3">
        {departments.map(d => (
          <Link key={d.name} className="card service" to={`/doctors?specialization=${encodeURIComponent(d.name)}`}>
            <h3>{d.name}</h3>
            <p className="muted">
              {d.doctor_count} doctor{d.doctor_count === 1 ? '' : 's'} · {d.available_doctors} available
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
