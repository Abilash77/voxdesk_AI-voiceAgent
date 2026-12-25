import React, { useMemo, useState } from 'react';
import { AlertCircle, Plus, Search, ShieldAlert } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatCurrency } from '../../lib/audio';
import type { Appointment, SupportTicket } from '../../types/domain';

export const AppointmentsPage: React.FC = () => {
  const { user, workspace, upsertAppointment } = useWorkspace();
  const [tab, setTab] = useState<'appointments' | 'doctors' | 'departments' | 'diagnostics' | 'insurance'>('appointments');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('+91 90000 ');
  const [doctorId, setDoctorId] = useState(workspace?.doctors[0]?.id || 'DOC-01');
  const [date, setDate] = useState(new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState('10:00');
  const [reason, setReason] = useState('General consultation');
  const [formError, setFormError] = useState<string | null>(null);
  const currency = workspace?.settings.currency || 'INR';

  const doctors = workspace?.doctors || [];
  const departments = workspace?.departments || [];
  const diagnostics = workspace?.diagnosticTests || [];
  const insurers = workspace?.insuranceProviders || [];

  const appointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (workspace?.appointments || []).filter(
      (a) =>
        !q ||
        `${a.id} ${a.patientName} ${a.doctorName} ${a.departmentName} ${a.status}`.toLowerCase().includes(q)
    );
  }, [workspace?.appointments, search]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !patientName.trim()) {
      setFormError('Synthetic patient name is required.');
      return;
    }
    const doc = doctors.find((d) => d.id === doctorId);
    if (!doc) return;
    setFormError(null);
    const now = new Date().toISOString();
    const appt: Appointment = {
      id: `APT-${Math.floor(2100 + Math.random() * 7899)}`,
      ownerId: user.uid,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      doctorId: doc.id,
      doctorName: doc.name,
      departmentName: doc.departmentName,
      date,
      timeSlot,
      consultationFee: doc.consultationFee,
      reason: reason.trim(),
      status: 'scheduled',
      bookingType: 'consultation',
      createdAt: now,
      updatedAt: now,
    };
    const res = await upsertAppointment(appt, true);
    if (!res.ok) {
      setFormError(res.error || 'Duplicate booking prevented.');
      return;
    }
    setPatientName('');
    setShowModal(false);
  };

  const handleCancelAppt = async (appt: Appointment) => {
    await upsertAppointment(
      { ...appt, status: 'cancelled', updatedAt: new Date().toISOString() },
      false
    );
  };

  return (
    <div className="space-y-5">
      {/* Safety notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>
          Synthetic patient data only. Duplicate slot bookings are blocked automatically. The voice agent never diagnoses, prescribes, or gives medical advice and escalates emergencies to 108 / 112 / 911.
        </span>
      </div>

      {/* Tabs + CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
          {[
            ['appointments', `Appointments (${workspace?.appointments.length || 0})`],
            ['doctors', `Doctors (${doctors.length})`],
            ['departments', `Departments (${departments.length})`],
            ['diagnostics', `Diagnostics (${diagnostics.length})`],
            ['insurance', `Insurance (${insurers.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                tab === k
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 w-fit whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Book Appointment
        </button>
      </div>

      {tab === 'appointments' && (
        <>
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, doctor, or department…"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-medium">ID</th>
                  <th className="py-3 px-4 font-medium">Patient (Synthetic)</th>
                  <th className="py-3 px-4 font-medium">Doctor / Desk</th>
                  <th className="py-3 px-4 font-medium">Date & Slot</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Fee</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {appointments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{a.id}</td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{a.patientName}</div>
                      <div className="text-[11px] text-slate-500">{a.reason}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{a.doctorName}</div>
                      <div className="text-[11px] text-slate-500">{a.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {a.date} · {a.timeSlot}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize text-slate-700 dark:text-slate-300">
                      {a.status}
                    </td>
                    <td className="py-3 px-4 font-mono tabular text-xs text-right text-slate-900 dark:text-slate-100">
                      {formatCurrency(a.consultationFee, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {a.status !== 'cancelled' && (
                        <button
                          onClick={() => void handleCancelAppt(a)}
                          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'doctors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {doctors.map((d) => (
            <div key={d.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 font-mono">{d.id} · {d.departmentName}</div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{d.name}</h4>
                  <div className="text-xs text-slate-500">{d.qualification} · {d.experienceYears} yrs exp</div>
                </div>
                <span className="font-mono tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(d.consultationFee, currency)}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div>Room {d.roomNumber} · {d.languages.join(', ')}</div>
                <div>Days: {d.availableDays.join(', ')}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {departments.map((dep) => (
            <div key={dep.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{dep.name}</h4>
                <span className="font-mono text-xs text-slate-500">Ext {dep.extension}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">{dep.description}</p>
              <div className="mt-3 text-xs text-slate-500">
                {dep.floor} · {dep.timings} · Head: {dep.headDoctor}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'diagnostics' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">Test Name</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Preparation</th>
                <th className="py-3 px-4 font-medium">Report</th>
                <th className="py-3 px-4 font-medium text-right">Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {diagnostics.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 text-xs font-medium text-slate-900 dark:text-slate-100">{t.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{t.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{t.preparation}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{t.reportTurnaround}</td>
                  <td className="py-3 px-4 font-mono tabular text-xs text-right font-medium text-slate-900 dark:text-slate-100">
                    {formatCurrency(t.fee, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'insurance' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insurers.map((ins) => (
            <div key={ins.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ins.name}</h4>
                <span className="text-xs text-slate-500">
                  {ins.cashlessAvailable ? 'Cashless TPA' : 'Reimbursement only'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">{ins.notes}</p>
              <div className="text-xs text-slate-500 mt-2">TPA Desk: {ins.deskHours}</div>
            </div>
          ))}
        </div>
      )}

      {/* Book Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleBook}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              New Appointment (Synthetic Patient)
            </h3>
            {formError && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {formError}
              </div>
            )}
            <input
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient full name (synthetic)"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="Synthetic contact phone"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.departmentName}) — {formatCurrency(d.consultationFee, currency)}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
              <select
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              >
                {['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '16:00', '16:30', '17:00'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Visit reason (non-diagnostic)"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setShowModal(false); setFormError(null); }}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                Confirm Slot
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const SupportTicketsPage: React.FC = () => {
  const { user, workspace, upsertTicket } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [subject, setSubject] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<SupportTicket['priority']>('medium');

  const tickets = (workspace?.tickets || []).filter(
    (t) => statusFilter === 'all' || t.status === statusFilter
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !subject.trim() || !customerName.trim()) return;
    const now = new Date().toISOString();
    await upsertTicket(
      {
        id: `TKT-${Math.floor(4000 + Math.random() * 5999)}`,
        ownerId: user.uid,
        source: 'custom',
        customerName: customerName.trim(),
        subject: subject.trim(),
        description: description.trim(),
        priority,
        status: priority === 'urgent' ? 'escalated' : 'open',
        createdAt: now,
        updatedAt: now,
      },
      true
    );
    setSubject('');
    setCustomerName('');
    setDescription('');
    setShowCreate(false);
  };

  const changeStatus = async (t: SupportTicket, status: SupportTicket['status']) => {
    await upsertTicket({ ...t, status, updatedAt: new Date().toISOString() }, false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit">
          {['all', 'open', 'in_progress', 'escalated', 'resolved'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap transition-colors ${
                statusFilter === s
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 w-fit"
        >
          <Plus className="w-3.5 h-3.5" />
          New Ticket
        </button>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Ticket ID</th>
              <th className="py-3 px-4 font-medium">Subject</th>
              <th className="py-3 px-4 font-medium">Customer</th>
              <th className="py-3 px-4 font-medium">Source</th>
              <th className="py-3 px-4 font-medium">Priority</th>
              <th className="py-3 px-4 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {tickets.map((t) => (
              <tr key={t.id}>
                <td className="py-3 px-4 font-mono text-xs text-slate-500">{t.id}</td>
                <td className="py-3 px-4">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{t.subject}</div>
                  <div className="text-[11px] text-slate-500 max-w-md truncate">{t.description}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{t.customerName}</td>
                <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-400">{t.source}</td>
                <td className="py-3 px-4 text-xs capitalize text-slate-700 dark:text-slate-300">{t.priority}</td>
                <td className="py-3 px-4">
                  <select
                    value={t.status}
                    onChange={(e) => void changeStatus(t, e.target.value as SupportTicket['status'])}
                    className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="escalated">Escalated</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Create Support Ticket</h3>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer / Patient Name"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ticket subject"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as SupportTicket['priority'])}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Issue details…"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                Cancel
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium">
                Create Ticket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
