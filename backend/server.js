require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const STATUSES = ['Present', 'Absent', 'Late', 'Leave'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* ---------- Models ---------- */
const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, default: 'admin' },
}));

const Employee = mongoose.model('Employee', new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  empId: { type: String, required: true, unique: true, trim: true },
  department: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, match: /^\S+@\S+\.\S+$/ },
  phone: { type: String, trim: true, default: '', match: /^$|^[+\d][\d\s-]{6,15}$/ },
}, { timestamps: true }));

const attSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  date: { type: String, required: true, match: DATE_RE },
  status: { type: String, enum: STATUSES, required: true },
}, { timestamps: true });
attSchema.index({ employee: 1, date: 1 }, { unique: true });
const Attendance = mongoose.model('Attendance', attSchema);

/* ---------- App ---------- */
const app = express();
const origins = (process.env.CLIENT_URL || '*').split(',').map(s => s.trim());
app.use(cors({ origin: origins.includes('*') ? true : origins }));
app.use(express.json());

/* Lazy, cached DB connection (works locally and on serverless hosts like Vercel) */
let connecting;
async function seedAdmin() {
  if (await User.exists({})) return;
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await User.create({ email: ADMIN_EMAIL, password: await bcrypt.hash(ADMIN_PASSWORD, 10) });
    console.log('Admin user created:', ADMIN_EMAIL);
  }
}
function connect() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET');
  return (connecting ||= mongoose.connect(process.env.MONGO_URI).then(seedAdmin));
}
app.use(async (req, res, next) => {
  try { await connect(); next(); } catch (e) { connecting = null; next(e); }
});

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const auth = (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ message: 'Please log in again.' }); }
};

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { email = '', password = '' } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(String(password), user.password)))
    return res.status(401).json({ message: 'Invalid email or password.' });
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, email: user.email });
}));

/* Everything below requires a valid admin token */
app.use('/api', auth);

/* Employees: CRUD */
app.get('/api/employees', wrap(async (req, res) => {
  const q = (req.query.search || '').trim();
  const filter = q ? { $or: ['name', 'empId', 'department', 'email'].map(f => ({ [f]: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') })) } : {};
  res.json(await Employee.find(filter).sort({ name: 1 }));
}));

app.post('/api/employees', wrap(async (req, res) => {
  const { name, empId, department, email, phone } = req.body;
  res.status(201).json(await Employee.create({ name, empId, department, email, phone }));
}));

app.put('/api/employees/:id', wrap(async (req, res) => {
  const { name, empId, department, email, phone } = req.body;
  const emp = await Employee.findByIdAndUpdate(req.params.id, { name, empId, department, email, phone },
    { new: true, runValidators: true });
  if (!emp) return res.status(404).json({ message: 'Employee not found.' });
  res.json(emp);
}));

app.delete('/api/employees/:id', wrap(async (req, res) => {
  const emp = await Employee.findByIdAndDelete(req.params.id);
  if (!emp) return res.status(404).json({ message: 'Employee not found.' });
  await Attendance.deleteMany({ employee: emp._id });
  res.json({ message: 'Deleted.' });
}));

/* Attendance */
app.get('/api/attendance', wrap(async (req, res) => {
  const { date, from, to, employee } = req.query;
  const f = {};
  if (employee) f.employee = employee;
  if (date) f.date = date;
  else if (from || to) f.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  res.json(await Attendance.find(f).populate('employee', 'name empId department').sort({ date: -1 }));
}));

// Bulk save: [{ employee, date, status }]
app.put('/api/attendance', wrap(async (req, res) => {
  const rows = Array.isArray(req.body) ? req.body : [];
  for (const r of rows)
    if (!DATE_RE.test(r.date) || !STATUSES.includes(r.status) || !mongoose.isValidObjectId(r.employee))
      return res.status(400).json({ message: 'Invalid attendance row.' });
  await Attendance.bulkWrite(rows.map(r => ({
    updateOne: { filter: { employee: r.employee, date: r.date }, update: { $set: { status: r.status } }, upsert: true },
  })));
  res.json({ saved: rows.length });
}));

app.delete('/api/attendance/:id', wrap(async (req, res) => {
  await Attendance.findByIdAndDelete(req.params.id);
  res.json({ message: 'Deleted.' });
}));

/* Dashboard summary */
app.get('/api/dashboard', wrap(async (req, res) => {
  const iso = d => d.toISOString().slice(0, 10);
  const today = req.query.today && DATE_RE.test(req.query.today) ? req.query.today : iso(new Date());
  const days = [...Array(7)].map((_, i) => iso(new Date(new Date(today).getTime() - (6 - i) * 864e5)));
  const [emps, recs] = await Promise.all([Employee.find(), Attendance.find({ date: { $in: days } })]);
  const total = emps.length;
  const todayRecs = recs.filter(r => r.date === today);
  const counts = Object.fromEntries(STATUSES.map(s => [s, todayRecs.filter(r => r.status === s).length]));
  const week = days.map(d => {
    const n = recs.filter(r => r.date === d && ['Present', 'Late'].includes(r.status)).length;
    return { date: d, rate: total ? Math.round(n / total * 100) : 0 };
  });
  const depts = {};
  emps.forEach(e => {
    const d = depts[e.department] ||= { department: e.department, employees: 0, presentToday: 0 };
    d.employees++;
    if (todayRecs.some(r => r.employee.equals(e._id) && ['Present', 'Late'].includes(r.status))) d.presentToday++;
  });
  res.json({ today, total, counts, notMarked: Math.max(total - todayRecs.length, 0), week, departments: Object.values(depts) });
}));

/* Errors */
app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ message: 'That employee ID or record already exists.' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors).map(e => e.message).join(' ') });
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id.' });
  console.error(err);
  res.status(500).json({ message: 'Server error.' });
});

/* Start (local) / export (Vercel) */
module.exports = app;
if (require.main === module) {
  connect()
    .then(() => app.listen(process.env.PORT || 5000, () => console.log('API running')))
    .catch(e => { console.error(e); process.exit(1); });
}