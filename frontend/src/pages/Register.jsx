import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../api.js';
import { useAuth } from '../auth.jsx';

function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Please enter your full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!/^[+()\-\d\s]{7,20}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number';
  if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) {
    e.password = 'At least 8 characters, with a letter and a number';
  }
  if (f.password !== f.confirm) e.confirm = 'Passwords do not match';
  return e;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  async function submit(ev) {
    ev.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError('');
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password });
      navigate('/book', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(err.details);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const field = (key, label, type = 'text', autoComplete) => (
    <div className={`field ${errors[key] ? 'has-error' : ''}`}>
      <label htmlFor={key}>{label}</label>
      <input id={key} type={type} autoComplete={autoComplete} value={form[key]} onChange={e => set(key, e.target.value)} />
      {errors[key] && <span className="error" role="alert">{errors[key]}</span>}
    </div>
  );

  return (
    <section className="container page narrow">
      <h1>Create a patient account</h1>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <form className="card form" onSubmit={submit} noValidate>
        {field('name', 'Full name', 'text', 'name')}
        {field('email', 'Email address', 'email', 'email')}
        {field('phone', 'Phone number', 'tel', 'tel')}
        {field('password', 'Password', 'password', 'new-password')}
        {field('confirm', 'Confirm password', 'password', 'new-password')}
        <button className="btn" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
        <p className="muted">Already registered? <Link to="/login">Log in</Link></p>
        <p className="muted">Use fictional details only. This is a training system.</p>
      </form>
    </section>
  );
}
