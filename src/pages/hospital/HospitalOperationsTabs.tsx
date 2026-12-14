import React, { useState } from 'react';
import { Plus, Trash2, CalendarOff, Stethoscope, Clock, Layers } from 'lucide-react';
import { Badge, Button, Modal, useToast } from '../../components/ui/Primitives';
import { apiFetch, formatInr, formatTime12h } from '../../lib/api';
import type { HospitalOverviewData } from './hospitalTypes';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface OperationsProps {
  tab: string;
  data: HospitalOverviewData;
  today: string;
  canDoctors: boolean;
  canSchedules: boolean;
  canDepartments: boolean;
  onRefresh: () => Promise<void>;
}

export function HospitalOperationsTabs({
  tab,
  data,
  today,
  canDoctors,
  canSchedules,
  canDepartments,
  onRefresh,
}: OperationsProps) {
  const { toast } = useToast();

  // Doctors affiliate modal
  const [affOpen, setAffOpen] = useState(false);
  const [affForm, setAffForm] = useState({
    doctorId: data.availableDoctors[0]?.id || '',
    departmentId: data.departments[0]?.id || '',
    branchId: data.branches[0]?.id || '',
    consultationFee: '700',
    onlineFee: '550',
    slotDurationMinutes: '15',
  });

  // Schedules & exceptions state
  const [schedForm, setSchedForm] = useState({
    affiliationId: data.doctors[0]?.affiliation_id || '',
    dayOfWeek: '1',
    startTime: '09:00',
    endTime: '13:00',
    consultationMode: 'both',
    slotDurationMinutes: '15',
  });
  const [excForm, setExcForm] = useState({
    doctorId: data.doctors[0]?.id || '',
    exceptionDate: today,
    exceptionType: 'blocked',
    reason: '',
  });

  // Departments modal
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptFloor, setDeptFloor] = useState('Floor 3');

  const updateFee = async (doctorId: string, consultationFee: number, isActive?: boolean) => {
    try {
      await apiFetch('/api/ops/hospital/affiliation-fee', {
        method: 'PATCH',
        body: JSON.stringify({
          hospitalId: data.hospital.id,
          doctorId,
          consultationFee,
          onlineFee: Math.max(300, consultationFee - 150),
          isActive,
        }),
      });
      toast('Doctor configuration updated!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update doctor', 'error');
    }
  };

  const affiliateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!affForm.doctorId) return;
    try {
      await apiFetch('/api/ops/hospital/affiliations', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: data.hospital.id,
          doctorId: affForm.doctorId,
          departmentId: affForm.departmentId || null,
          branchId: affForm.branchId || null,
          consultationFee: Number(affForm.consultationFee),
          onlineFee: Number(affForm.onlineFee),
          slotDurationMinutes: Number(affForm.slotDurationMinutes),
        }),
      });
      toast('Doctor affiliated with hospital!', 'success');
      setAffOpen(false);
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Affiliation failed', 'error');
    }
  };

  const addSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedForm.affiliationId) return;
    try {
      await apiFetch('/api/ops/hospital/schedules', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: data.hospital.id,
          affiliationId: schedForm.affiliationId,
          dayOfWeek: Number(schedForm.dayOfWeek),
          startTime: schedForm.startTime,
          endTime: schedForm.endTime,
          consultationMode: schedForm.consultationMode,
          slotDurationMinutes: Number(schedForm.slotDurationMinutes),
        }),
      });
      toast('Doctor schedule added & slots updated!', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add schedule', 'error');
    }
  };

  const deleteSchedule = async (id: string) => {
    try {
      await apiFetch(`/api/ops/hospital/schedules/${id}`, { method: 'DELETE' });
      toast('Schedule block removed', 'info');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const addException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excForm.doctorId) return;
    try {
      await apiFetch('/api/ops/hospital/schedules/exceptions', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: data.hospital.id,
          ...excForm,
        }),
      });
      toast('Schedule exception recorded & slots blocked', 'success');
      setExcForm((prev) => ({ ...prev, reason: '' }));
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add exception', 'error');
    }
  };

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ops/hospital/departments', {
        method: 'POST',
        body: JSON.stringify({ hospitalId: data.hospital.id, name: deptName, floor: deptFloor }),
      });
      toast('Department added!', 'success');
      setDeptOpen(false);
      setDeptName('');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add department', 'error');
    }
  };

  const toggleDepartment = async (depId: string, nextActive: boolean) => {
    try {
      await apiFetch(`/api/ops/hospital/departments/${depId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast('Department status updated', 'success');
      await onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* DOCTORS MANAGEMENT */}
      {tab === 'doctors' && canDoctors && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-[#7C3AED]" /> Affiliated Doctors & Fees ({data.doctors.length})
              </h3>
              <p className="text-xs text-[#6B6085]">
                Manage clinic & online fees, slot durations, and active doctor affiliations.
              </p>
            </div>
            {data.availableDoctors.length > 0 && (
              <Button
                size="sm"
                onClick={() => {
                  setAffForm((f) => ({
                    ...f,
                    doctorId: data.availableDoctors[0]?.id || '',
                    departmentId: data.departments[0]?.id || '',
                    branchId: data.branches[0]?.id || '',
                  }));
                  setAffOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Affiliate Doctor
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                  <th className="py-2.5 pr-4">Doctor</th>
                  <th className="py-2.5 pr-4">Specialization / Dept</th>
                  <th className="py-2.5 pr-4">Slot Duration</th>
                  <th className="py-2.5 pr-4">Clinic / Online Fee</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9FA]">
                {data.doctors.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#1F1738]">{d.full_name}</div>
                      <div className="text-[#6B6085]">{d.qualifications_summary}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="text-[#7C3AED] font-semibold">{d.specialization_name}</div>
                      <div className="text-[#6B6085]">{d.department_name || 'General OPD'}</div>
                    </td>
                    <td className="py-3 pr-4">{d.slot_duration_minutes} mins</td>
                    <td className="py-3 pr-4">
                      <div className="font-extrabold">{formatInr(d.consultation_fee)}</div>
                      <div className="text-[#6B6085]">Online: {formatInr(d.online_fee)}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={d.affiliation_active === 1 ? 'green' : 'slate'}>
                        {d.affiliation_active === 1 ? 'Active' : 'Paused'}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => updateFee(d.id, d.consultation_fee + 50)}>
                          +₹50
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateFee(d.id, Math.max(300, d.consultation_fee - 50))}
                        >
                          -₹50
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => updateFee(d.id, d.consultation_fee, d.affiliation_active !== 1)}
                        >
                          {d.affiliation_active === 1 ? 'Pause' : 'Activate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DOCTOR SCHEDULES & AVAILABILITY */}
      {tab === 'schedules' && canSchedules && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#7C3AED]" /> Weekly Doctor Schedules ({data.schedules.length})
            </h3>
            <div className="space-y-2 max-h-[420px] overflow-y-auto text-xs">
              {data.schedules.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[#1F1738]">
                      {sc.doctor_name} · <span className="text-[#7C3AED]">{DAYS[sc.day_of_week]}</span>
                    </div>
                    <div className="text-[#6B6085]">
                      {formatTime12h(sc.start_time)} – {formatTime12h(sc.end_time)} · Mode: {sc.consultation_mode}
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => deleteSchedule(sc.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="cs-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#1F1738]">Add Consulting Schedule</h3>
              <form onSubmit={addSchedule} className="space-y-3 text-xs">
                <select
                  value={schedForm.affiliationId}
                  onChange={(e) => setSchedForm({ ...schedForm, affiliationId: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  {data.doctors.map((d) => (
                    <option key={d.affiliation_id} value={d.affiliation_id}>
                      {d.full_name} ({d.specialization_name})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={schedForm.dayOfWeek}
                    onChange={(e) => setSchedForm({ ...schedForm, dayOfWeek: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  >
                    {DAYS.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={schedForm.consultationMode}
                    onChange={(e) => setSchedForm({ ...schedForm, consultationMode: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                  >
                    <option value="both">In-Person & Online</option>
                    <option value="in_person">In-Person Only</option>
                    <option value="online">Online Only</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="time"
                    value={schedForm.startTime}
                    onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] px-2.5"
                  />
                  <input
                    type="time"
                    value={schedForm.endTime}
                    onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] px-2.5"
                  />
                  <select
                    value={schedForm.slotDurationMinutes}
                    onChange={(e) => setSchedForm({ ...schedForm, slotDurationMinutes: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] px-2"
                  >
                    <option value="10">10m slots</option>
                    <option value="15">15m slots</option>
                    <option value="20">20m slots</option>
                    <option value="30">30m slots</option>
                  </select>
                </div>
                <Button type="submit" className="w-full">
                  Add Weekly Schedule
                </Button>
              </form>
            </div>

            <div className="cs-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#1F1738] flex items-center gap-2">
                <CalendarOff className="h-4 w-4 text-[#EA580C]" /> Holidays & Blocked Dates
              </h3>
              <form onSubmit={addException} className="space-y-2.5 text-xs">
                <select
                  value={excForm.doctorId}
                  onChange={(e) => setExcForm({ ...excForm, doctorId: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3"
                >
                  {data.doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={excForm.exceptionDate}
                    min={today}
                    onChange={(e) => setExcForm({ ...excForm, exceptionDate: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] px-3"
                  />
                  <select
                    value={excForm.exceptionType}
                    onChange={(e) => setExcForm({ ...excForm, exceptionType: e.target.value })}
                    className="h-10 rounded-xl border border-[#E2D9F3] px-3"
                  >
                    <option value="blocked">Blocked</option>
                    <option value="holiday">Holiday</option>
                    <option value="emergency_leave">Emergency Leave</option>
                  </select>
                </div>
                <input
                  placeholder="Reason (e.g., Medical Conference)"
                  value={excForm.reason}
                  onChange={(e) => setExcForm({ ...excForm, reason: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
                <Button type="submit" variant="secondary" className="w-full">
                  Block Availability Date
                </Button>
              </form>

              {data.exceptions.length > 0 && (
                <div className="space-y-1.5 pt-2 max-h-36 overflow-y-auto text-xs">
                  {data.exceptions.map((ex) => (
                    <div key={ex.id} className="rounded-xl bg-[#FFF1E6] px-3 py-2 flex justify-between">
                      <span className="font-bold text-[#1F1738]">
                        {ex.doctor_name} · {ex.exception_date}
                      </span>
                      <Badge tone="peach">{ex.exception_type}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DEPARTMENTS MANAGEMENT */}
      {tab === 'departments' && canDepartments && (
        <div className="cs-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#7C3AED]" /> Clinical Departments ({data.departments.length})
            </h3>
            <Button size="sm" onClick={() => setDeptOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Department
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {data.departments.map((dep) => (
              <div
                key={dep.id}
                className="rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-4 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold text-[#1F1738] text-sm">{dep.name}</div>
                  <div className="text-[#6B6085] mt-0.5">
                    {dep.floor} · {dep.doctor_count} Doctors
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleDepartment(dep.id, dep.is_active !== 1)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    dep.is_active === 1 ? 'bg-[#ECFDF5] text-[#16A34A]' : 'bg-[#EFE9FA] text-[#6B6085]'
                  }`}
                >
                  {dep.is_active === 1 ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Affiliate Doctor Modal */}
      <Modal open={affOpen} onClose={() => setAffOpen(false)} title="Affiliate Verified Doctor">
        <form onSubmit={affiliateDoctor} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Verified Doctor</label>
            <select
              value={affForm.doctorId}
              onChange={(e) => setAffForm({ ...affForm, doctorId: e.target.value })}
              className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
            >
              {data.availableDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} ({d.specialization_name})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Department</label>
              <select
                value={affForm.departmentId}
                onChange={(e) => setAffForm({ ...affForm, departmentId: e.target.value })}
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                {data.departments.map((dep) => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Slot Duration</label>
              <select
                value={affForm.slotDurationMinutes}
                onChange={(e) => setAffForm({ ...affForm, slotDurationMinutes: e.target.value })}
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                <option value="10">10 mins</option>
                <option value="15">15 mins</option>
                <option value="20">20 mins</option>
                <option value="30">30 mins</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              placeholder="Clinic Fee (INR)"
              value={affForm.consultationFee}
              onChange={(e) => setAffForm({ ...affForm, consultationFee: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <input
              type="number"
              required
              placeholder="Online Fee (INR)"
              value={affForm.onlineFee}
              onChange={(e) => setAffForm({ ...affForm, onlineFee: e.target.value })}
              className="h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
          </div>
          <Button type="submit" className="w-full">
            Affiliate Doctor
          </Button>
        </form>
      </Modal>

      {/* Add Dept Modal */}
      <Modal open={deptOpen} onClose={() => setDeptOpen(false)} title="Add Hospital Department">
        <form onSubmit={addDepartment} className="space-y-3 text-xs">
          <input
            required
            placeholder="Department Name (e.g., Robotic Surgery)"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <input
            required
            placeholder="Floor (e.g., Floor 4)"
            value={deptFloor}
            onChange={(e) => setDeptFloor(e.target.value)}
            className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
          />
          <Button type="submit" className="w-full">
            Create Department
          </Button>
        </form>
      </Modal>
    </div>
  );
}
