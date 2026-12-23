import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const close = () => setOpen(false);
  const isAdmin = user && user.role === 'admin';

  const links = [
    ['/', 'Home'],
    ['/doctors', 'Doctors'],
    ['/departments', 'Departments'],
    ...(!isAdmin ? [['/book', 'Book Appointment']] : []),
    ['/my-appointments', isAdmin ? 'All Appointments' : 'My Appointments'],
    ['/about', 'About'],
    ['/contact', 'Contact'],
  ];

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={close}>
          <img src="/logo.svg" alt="" width="36" height="36" />
          <span>MediCare Hospital</span>
        </Link>
        <button className="menu-toggle" aria-label="Toggle navigation menu" aria-expanded={open}
          onClick={() => setOpen(o => !o)}>
          {open ? '✕' : '☰'}
        </button>
        <nav className={`nav-links ${open ? 'open' : ''}`} aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={close}>{label}</NavLink>
          ))}
          {isAdmin && <NavLink to="/admin" className="admin-link" onClick={close}>Admin</NavLink>}
          {user ? (
            <>
              <span className="whoami">{user.name} ({user.role})</span>
              <button className="btn btn-outline btn-sm" onClick={() => { logout(); close(); navigate('/'); }}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" onClick={close}>Log in</NavLink>
              <NavLink to="/register" className="admin-link" onClick={close}>Register</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
