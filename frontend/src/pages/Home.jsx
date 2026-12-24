import { Link } from 'react-router-dom';

const SERVICES = [
  ['❤️', 'Cardiology', 'Heart care, diagnostics and follow-up.'],
  ['🧠', 'Neurology', 'Brain, spine and nervous system care.'],
  ['👶', 'Pediatrics', 'Gentle care for infants and children.'],
  ['🦴', 'Orthopedics', 'Bones, joints and sports injuries.'],
  ['🩺', 'General Medicine', 'Everyday health and preventive checkups.'],
  ['👂', 'ENT', 'Ear, nose and throat treatment.'],
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <h1>Quality healthcare, booked in minutes.</h1>
            <p>
              Find a specialist, check live availability and book your appointment online with
              MediCare Hospital.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-light" to="/book">Book an appointment</Link>
              <Link className="btn btn-ghost" to="/doctors">Find a doctor</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="container page">
        <h2>Our healthcare services</h2>
        <div className="grid grid-3">
          {SERVICES.map(([icon, title, text]) => (
            <Link key={title} to={`/doctors?specialization=${encodeURIComponent(title)}`} className="card service">
              <span className="service-icon" aria-hidden="true">{icon}</span>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="container page cta">
        <h2>Need to check an existing booking?</h2>
        <p>Search your appointments by name or email address.</p>
        <Link className="btn" to="/my-appointments">My Appointments</Link>
      </section>
    </>
  );
}
