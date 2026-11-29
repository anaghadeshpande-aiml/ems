import { useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api.js';

const STATUSES = ['Present', 'Absent', 'Late', 'Leave'];
const iso = d => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const today = iso(new Date());

/* ---------- Login ---------- */
function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('/auth/login', { method: 'POST', body: { email, password } }); setToken(r.token); onLogin(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="center">
      <form className="card login" onSubmit={submit}>
        <h2>EMS Admin Login</h2>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <div className="err">{err}</div>
        <button className="btn p" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

/* ---------- Dashboard ---------- */
function Dashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/dashboard?today=' + today).then(setD).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="err">{err}</p>;
  if (!d) return <p className="empty">Loading…</p>;
  const stat = (v, l) => <div className="card stat"><b>{v}</b><span>{l}</span></div>;
  return (
    <>
      <h2>Dashboard – {d.today}</h2>
      <div className="grid">
        {stat(d.total, 'Employees')}{stat(d.counts.Present, 'Present today')}{stat(d.counts.Absent, 'Absent today')}
        {stat(d.counts.Late, 'Late today')}{stat(d.counts.Leave, 'On leave')}{stat(d.notMarked, 'Not marked yet')}
      </div>
      <div className="card">
        <b>Attendance rate – last 7 days</b>
        <p className="note">Present or late as a share of all employees.</p>
        <div className="bars">
          {d.week.map(w => (
            <div key={w.date}><i style={{ height: Math.max(w.rate, 2) + '%' }} />{w.rate}%<br />{w.date.slice(5)}</div>
          ))}
        </div>
      </div>
      <h2 style={{ marginTop: 18 }}>By department</h2>
      <div className="wrap">
        <table>
          <thead><tr><th>Department</th><th>Employees</th><th>Present today</th></tr></thead>
          <tbody>
            {d.departments.length ? d.departments.map(x => (
              <tr key={x.department}><td>{x.department}</td><td>{x.employees}</td><td>{x.presentToday}</td></tr>
            )) : <tr><td colSpan="3" className="empty">No employees yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Employees ---------- */
const blank = { name: '', empId: '', department: '', email: '', phone: '' };

function EmployeeForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial || blank);
  const [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => {
    e.preventDefault(); setErr('');
    try {
      await api(initial ? `/employees/${initial._id}` : '/employees', { method: initial ? 'PUT' : 'POST', body: f });
      onSaved();
    } catch (x) { setErr(x.message); }
  };
  return (
    <div className="modal" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <form className="box" onSubmit={submit}>
        <h2>{initial ? 'Edit employee' : 'Add employee'}</h2>
        <label>Full name<input value={f.name} onChange={set('name')} required /></label>
        <label>Employee ID<input value={f.empId} onChange={set('empId')} required /></label>
        <label>Department<input value={f.department} onChange={set('department')} required /></label>
        <label>Email<input type="email" value={f.email} onChange={set('email')} required /></label>
        <label>Phone (optional)<input type="tel" value={f.phone} onChange={set('phone')} /></label>
        <div className="err">{err}</div>
        <div className="tools"><button className="btn p">Save</button><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
      </form>
    </div>
  );
}

function Employees() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);   // null | 'new' | employee
  const [del, setDel] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api('/employees?search=' + encodeURIComponent(q)).then(setList).catch(e => setErr(e.message)), [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const remove = async () => { try { await api('/employees/' + del._id, { method: 'DELETE' }); setDel(null); load(); } catch (x) { setErr(x.message); } };
  return (
    <>
      <h2>Employees ({list.length})</h2>
      <div className="tools">
        <input placeholder="Search name, ID, department…" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn p" onClick={() => setEdit('new')}>+ Add employee</button>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="wrap">
        <table>
          <thead><tr><th>Name</th><th>Emp ID</th><th>Department</th><th>Email</th><th>Phone</th><th>Actions</th></tr></thead>
          <tbody>
            {list.length ? list.map(e => (
              <tr key={e._id}>
                <td>{e.name}</td><td>{e.empId}</td><td>{e.department}</td><td>{e.email}</td><td>{e.phone}</td>
                <td>
                  <button className="btn s" onClick={() => setEdit(e)}>Edit</button>{' '}
                  <button className="btn s d" onClick={() => setDel(e)}>Delete</button>
                </td>
              </tr>
            )) : <tr><td colSpan="6" className="empty">No employees found.</td></tr>}
          </tbody>
        </table>
      </div>
      {edit && <EmployeeForm initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {del && (
        <div className="modal" onMouseDown={e => e.target === e.currentTarget && setDel(null)}>
          <div className="box">
            <h2>Delete {del.name}?</h2>
            <p className="note">This also removes all of their attendance records.</p>
            <div className="tools"><button className="btn d" onClick={remove}>Delete</button><button className="btn" onClick={() => setDel(null)}>Cancel</button></div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- Mark attendance ---------- */
function Mark() {
  const [date, setDate] = useState(today);
  const [emps, setEmps] = useState([]);
  const [saved, setSaved] = useState({});
  const [draft, setDraft] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/employees').then(setEmps).catch(e => setMsg(e.message)); }, []);
  useEffect(() => {
    setDraft({});
    api('/attendance?date=' + date).then(r => setSaved(Object.fromEntries(r.filter(x => x.employee).map(x => [x.employee._id, x.status])))).catch(e => setMsg(e.message));
  }, [date]);
  const save = async () => {
    const rows = Object.entries(draft).filter(([, s]) => s).map(([employee, status]) => ({ employee, date, status }));
    if (!rows.length) return setMsg('No changes to save.');
    try { await api('/attendance', { method: 'PUT', body: rows }); setSaved({ ...saved, ...draft }); setDraft({}); setMsg(`Saved ${rows.length} record(s).`); }
    catch (x) { setMsg(x.message); }
  };
  return (
    <>
      <h2>Mark attendance</h2>
      <div className="tools">
        <input type="date" value={date} max={today} onChange={e => setDate(e.target.value || today)} />
        <button className="btn" onClick={() => setDraft(Object.fromEntries(emps.map(e => [e._id, 'Present'])))}>Mark all present</button>
        <button className="btn p" onClick={save}>Save</button>
        <span className="note">{msg}</span>
      </div>
      <div className="wrap">
        <table>
          <thead><tr><th>Name</th><th>Emp ID</th><th>Department</th><th>Status</th></tr></thead>
          <tbody>
            {emps.length ? emps.map(e => (
              <tr key={e._id}>
                <td>{e.name}</td><td>{e.empId}</td><td>{e.department}</td>
                <td>
                  <select value={draft[e._id] ?? saved[e._id] ?? ''} onChange={ev => setDraft({ ...draft, [e._id]: ev.target.value })}>
                    <option value="">Not marked</option>
                    {STATUSES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </td>
              </tr>
            )) : <tr><td colSpan="4" className="empty">Add employees first.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Records ---------- */
function Records() {
  const [emps, setEmps] = useState([]);
  const [emp, setEmp] = useState('');
  const [from, setFrom] = useState(iso(Date.now() - 6 * 864e5));
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  useEffect(() => { api('/employees').then(setEmps).catch(() => {}); }, []);
  const load = useCallback(() => {
    const p = new URLSearchParams({ ...(emp && { employee: emp }), ...(from && { from }), ...(to && { to }) });
    api('/attendance?' + p).then(setRows).catch(e => setErr(e.message));
  }, [emp, from, to]);
  useEffect(load, [load]);
  const cnt = s => rows.filter(r => r.status === s).length;
  const remove = async id => { await api('/attendance/' + id, { method: 'DELETE' }); load(); };
  return (
    <>
      <h2>Attendance records</h2>
      <div className="tools">
        <select value={emp} onChange={e => setEmp(e.target.value)}>
          <option value="">All employees</option>
          {emps.map(e => <option key={e._id} value={e._id}>{e.name} ({e.empId})</option>)}
        </select>
        From <input type="date" value={from} onChange={e => setFrom(e.target.value)} />
        To <input type="date" value={to} onChange={e => setTo(e.target.value)} />
      </div>
      {err && <p className="err">{err}</p>}
      <p className="note">{rows.length} records – Present {cnt('Present')}, Late {cnt('Late')}, Absent {cnt('Absent')}, Leave {cnt('Leave')}</p>
      <div className="wrap">
        <table>
          <thead><tr><th>Date</th><th>Employee</th><th>Emp ID</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.length ? rows.map(r => (
              <tr key={r._id}>
                <td>{r.date}</td><td>{r.employee?.name || '(removed)'}</td><td>{r.employee?.empId}</td>
                <td className={'st ' + r.status}>{r.status}</td>
                <td><button className="btn s d" onClick={() => remove(r._id)}>Delete</button></td>
              </tr>
            )) : <tr><td colSpan="5" className="empty">No records for this filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Shell ---------- */
const VIEWS = { dash: ['Dashboard', Dashboard], emps: ['Employees', Employees], mark: ['Attendance', Mark], rec: ['Records', Records] };

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [view, setView] = useState('dash');
  if (!authed) return <Login onLogin={() => setAuthed(true)} />;
  const View = VIEWS[view][1];
  return (
    <>
      <header>
        <div className="bar">
          <div className="logo">EMS</div>
          <nav>{Object.entries(VIEWS).map(([k, [label]]) => (
            <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{label}</button>
          ))}</nav>
          <button className="btn s" onClick={() => { setToken(null); setAuthed(false); }}>Log out</button>
        </div>
      </header>
      <main><View key={view} /></main>
    </>
  );
}