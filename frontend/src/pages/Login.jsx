import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const user = await login(form.email.trim(), form.password);
      const next = params.get('next');
      navigate(next && next.startsWith('/') ? next : user.role === 'admin' ? '/admin' : '/my-appointments', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="container page narrow">
      <h1>Log in</h1>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <form className="card form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" required autoComplete="email" value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" required autoComplete="current-password" value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })} />
        </div>
        <button className="btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="muted">New patient? <Link to="/register">Create an account</Link></p>
      </form>
    </section>
  );
}
