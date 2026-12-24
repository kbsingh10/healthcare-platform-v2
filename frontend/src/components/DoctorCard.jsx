import { Link } from 'react-router-dom';

export default function DoctorCard({ doctor, onDetails }) {
  const available = doctor.availability === 'Available';
  return (
    <article className="card doctor-card">
      <div className="avatar" aria-hidden="true">{doctor.name.replace('Dr. ', '').charAt(0)}</div>
      <h3>{doctor.name}</h3>
      <p className="spec">{doctor.specialization}</p>
      <p className="muted">{doctor.experience} years experience</p>
      <p className="muted">Fee: NPR {doctor.consultation_fee.toLocaleString()}</p>
      <span className={`badge ${available ? 'badge-ok' : 'badge-off'}`}>{doctor.availability}</span>
      <div className="card-actions">
        <button className="btn btn-outline" onClick={() => onDetails(doctor)}>View details</button>
        {available ? (
          <Link className="btn" to={`/book?doctor=${doctor.id}`}>Book</Link>
        ) : (
          <button className="btn" disabled>Unavailable</button>
        )}
      </div>
    </article>
  );
}
