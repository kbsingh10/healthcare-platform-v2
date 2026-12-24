export default function About() {
  return (
    <section className="container page narrow">
      <h1>About MediCare Hospital</h1>
      <p>
        MediCare Hospital is a fictional multi-specialty hospital created for a DevOps practical lab.
        This application lets patients browse doctors, check availability and book appointments, while
        administrators monitor and manage the appointment schedule.
      </p>
      <h2>How this system is deployed</h2>
      <ul>
        <li>React + Vite frontend served as static files by Nginx.</li>
        <li>Node.js + Express API behind an Nginx reverse proxy on 127.0.0.1:3000.</li>
        <li>SQLite database stored outside the deployment directory so data survives redeploys.</li>
        <li>systemd keeps the API running; GitHub Actions self-hosted runners deploy every push to main.</li>
      </ul>
      <p className="muted">All patient information in this system is fictional.</p>
    </section>
  );
}
