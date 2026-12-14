import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText,
  Download,
  Upload,
  Users,
  ShieldCheck,
  Search,
  Pill,
  Plus,
  FolderHeart,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, EmptyState, Modal, useToast } from '../../components/ui/Primitives';
import { apiFetch } from '../../lib/api';
import { downloadPrescriptionPdf, type PrescriptionPdfData } from '../../lib/pdf';

interface MedicalRecordRow {
  id: string;
  category: string;
  title: string;
  record_date: string;
  hospital_name: string;
  doctor_name: string;
  file_name: string;
  family_member_name: string | null;
}

interface FamilyMemberRow {
  id: string;
  full_name: string;
  relationship: string;
  date_of_birth: string | null;
  gender: string | null;
  blood_group: string | null;
  phone: string | null;
  medical_notes: string | null;
}

export function HealthRecordsPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [tab, setTab] = useState<'prescriptions' | 'locker' | 'family'>(
    searchParams.get('tab') === 'prescriptions' ? 'prescriptions' : 'prescriptions'
  );
  const [prescriptions, setPrescriptions] = useState<PrescriptionPdfData[]>([]);
  const [records, setRecords] = useState<MedicalRecordRow[]>([]);
  const [family, setFamily] = useState<FamilyMemberRow[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    category: 'blood_test',
    title: '',
    recordDate: new Date().toISOString().slice(0, 10),
    hospitalName: '',
    doctorName: '',
    fileName: 'report.pdf',
  });

  const [familyOpen, setFamilyOpen] = useState(false);
  const [famForm, setFamForm] = useState({
    fullName: '',
    relationship: 'Mother',
    dateOfBirth: '',
    gender: 'Female',
    bloodGroup: 'O+',
    phone: '',
    medicalNotes: '',
  });

  const loadAll = async () => {
    const [rxRes, recRes, famRes] = await Promise.all([
      apiFetch<{ prescriptions: PrescriptionPdfData[] }>('/api/clinical/prescriptions'),
      apiFetch<{ records: MedicalRecordRow[] }>('/api/clinical/records'),
      apiFetch<{ members: FamilyMemberRow[] }>('/api/clinical/family'),
    ]);
    setPrescriptions(rxRes.prescriptions);
    setRecords(recRes.records);
    setFamily(famRes.members);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/clinical/records', { method: 'POST', body: JSON.stringify(uploadForm) });
      toast('Document saved securely to your Health Locker!', 'success');
      setUploadOpen(false);
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const handleAddFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/clinical/family', { method: 'POST', body: JSON.stringify(famForm) });
      toast('Family member profile added!', 'success');
      setFamilyOpen(false);
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not add family member', 'error');
    }
  };

  const filteredRecords = records.filter((r) => {
    if (catFilter !== 'all' && r.category !== catFilter) return false;
    if (search && !`${r.title} ${r.hospital_name} ${r.doctor_name}`.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <AppShell title="Digital Health Locker" showBack>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[
              { key: 'prescriptions', label: `Prescriptions (${prescriptions.length})` },
              { key: 'locker', label: `Health Documents (${records.length})` },
              { key: 'family', label: `Family Members (${family.length})` },
            ].map((tItem) => (
              <button
                key={tItem.key}
                type="button"
                onClick={() => setTab(tItem.key as typeof tab)}
                className={`rounded-2xl px-4 py-2 text-xs font-bold cursor-pointer ${
                  tab === tItem.key
                    ? 'bg-[#2E2A4A] text-white'
                    : 'bg-white border border-[#E2D9F3] text-[#6B6085]'
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {tab === 'locker' && (
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" /> Upload Record
              </Button>
            )}
            {tab === 'family' && (
              <Button size="sm" onClick={() => setFamilyOpen(true)}>
                <Plus className="h-4 w-4" /> Add Family Member
              </Button>
            )}
          </div>
        </div>

        {/* DIGITAL PRESCRIPTIONS */}
        {tab === 'prescriptions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {prescriptions.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No digital prescriptions yet"
                description="Doctor-issued prescriptions appear here right after consultation."
              />
            ) : (
              prescriptions.map((rx) => (
                <div key={rx.prescription_code} className="cs-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge tone="lavender">{rx.prescription_code}</Badge>
                      <h3 className="mt-2 text-base font-extrabold text-[#1F1738]">{rx.diagnosis}</h3>
                      <p className="text-xs text-[#6B6085]">
                        {rx.doctor_name} ({rx.specialization_name}) · {rx.hospital_name}
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => downloadPrescriptionPdf(rx)}>
                      <Download className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {rx.medicines.map((m, i) => (
                      <div
                        key={i}
                        className="rounded-2xl bg-[#F7F3FC] border border-[#EFE9FA] p-3 text-xs flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[#1F1738] inline-flex items-center gap-1.5">
                            <Pill className="h-3.5 w-3.5 text-[#7C3AED]" />
                            {m.medicine_name} ({m.strength})
                          </div>
                          <div className="text-[#6B6085] mt-0.5">
                            {m.dosage} · {m.frequency} · {m.food_timing.replace('_', ' ')} · {m.duration_days} days
                          </div>
                        </div>
                        <Badge tone="blue">
                          {m.morning_dose ? '1' : '0'}-{m.afternoon_dose ? '1' : '0'}-{m.night_dose ? '1' : '0'}
                        </Badge>
                      </div>
                    ))}
                  </div>

                  {rx.general_advice && (
                    <p className="text-xs text-[#6B6085] bg-[#ECFDF5]/60 rounded-xl p-2.5 border border-[#BBF7D0]">
                      <strong className="text-[#16A34A]">Advice:</strong> {rx.general_advice}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* HEALTH DOCUMENTS LOCKER */}
        {tab === 'locker' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#6B6085] absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search documents, hospitals, doctors..."
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-white border border-[#E2D9F3] text-sm"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-11 rounded-2xl bg-white border border-[#E2D9F3] px-4 text-xs font-bold"
              >
                <option value="all">All Categories</option>
                <option value="digital_prescription">Digital Prescriptions</option>
                <option value="previous_prescription">Previous Prescriptions</option>
                <option value="blood_test">Blood Test Reports</option>
                <option value="scan_report">Scan Reports</option>
                <option value="xray">X-Rays</option>
                <option value="discharge_summary">Discharge Summaries</option>
                <option value="vaccination">Vaccination Records</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRecords.map((rec) => (
                <div key={rec.id} className="cs-card p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <Badge tone="blue">{rec.category.replace('_', ' ')}</Badge>
                      <span className="text-[11px] font-semibold text-[#6B6085]">{rec.record_date}</span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-extrabold text-[#1F1738]">{rec.title}</h3>
                    <p className="text-xs text-[#6B6085] mt-1">
                      {rec.hospital_name} {rec.doctor_name ? `· ${rec.doctor_name}` : ''}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#EFE9FA] flex items-center justify-between text-xs">
                    <span className="text-[#16A34A] font-semibold inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" /> Private Encrypted
                    </span>
                    <span className="font-mono text-[11px] text-[#7C3AED]">{rec.file_name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FAMILY PROFILES */}
        {tab === 'family' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {family.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="No family members added"
                description="Add parents, children or spouse to book appointments and manage their records."
                action={<Button onClick={() => setFamilyOpen(true)}>Add Family Member</Button>}
              />
            ) : (
              family.map((fm) => (
                <div key={fm.id} className="cs-card p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="h-10 w-10 rounded-2xl bg-[#FFF1E6] text-[#EA580C] font-bold flex items-center justify-center">
                      {fm.full_name.slice(0, 1)}
                    </div>
                    <Badge tone="peach">{fm.relationship}</Badge>
                  </div>
                  <h3 className="text-base font-extrabold text-[#1F1738]">{fm.full_name}</h3>
                  <div className="text-xs text-[#6B6085] space-y-1">
                    <div>
                      Gender: {fm.gender || 'N/A'} · Blood Group: <strong>{fm.blood_group || 'N/A'}</strong>
                    </div>
                    {fm.date_of_birth && <div>DOB: {fm.date_of_birth}</div>}
                    {fm.medical_notes && <div className="text-[#1F1738] pt-1">{fm.medical_notes}</div>}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Upload Modal */}
        <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Medical Record">
          <form onSubmit={handleUpload} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Category</label>
              <select
                value={uploadForm.category}
                onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                <option value="blood_test">Blood Test Report</option>
                <option value="previous_prescription">Previous Prescription</option>
                <option value="scan_report">Scan Report</option>
                <option value="xray">X-Ray</option>
                <option value="discharge_summary">Discharge Summary</option>
                <option value="vaccination">Vaccination Record</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Document Title</label>
              <input
                required
                value={uploadForm.title}
                onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                placeholder="e.g., Thyroid Panel Report"
                className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Record Date</label>
                <input
                  type="date"
                  required
                  value={uploadForm.recordDate}
                  onChange={(e) => setUploadForm({ ...uploadForm, recordDate: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Hospital / Lab Name</label>
                <input
                  value={uploadForm.hospitalName}
                  onChange={(e) => setUploadForm({ ...uploadForm, hospitalName: e.target.value })}
                  placeholder="Reddy Diagnostics"
                  className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">Select File</label>
              <input
                type="file"
                onChange={(e) =>
                  setUploadForm({ ...uploadForm, fileName: e.target.files?.[0]?.name || 'document.pdf' })
                }
                className="w-full text-xs"
              />
            </div>
            <Button type="submit" className="w-full">
              <FolderHeart className="h-4 w-4" /> Save to Health Locker
            </Button>
          </form>
        </Modal>

        {/* Add Family Modal */}
        <Modal open={familyOpen} onClose={() => setFamilyOpen(false)} title="Add Family Member">
          <form onSubmit={handleAddFamily} className="space-y-3 text-xs">
            <input
              required
              placeholder="Full Name"
              value={famForm.fullName}
              onChange={(e) => setFamForm({ ...famForm, fullName: e.target.value })}
              className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={famForm.relationship}
                onChange={(e) => setFamForm({ ...famForm, relationship: e.target.value })}
                className="h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                <option>Mother</option>
                <option>Father</option>
                <option>Spouse</option>
                <option>Daughter</option>
                <option>Son</option>
              </select>
              <select
                value={famForm.bloodGroup}
                onChange={(e) => setFamForm({ ...famForm, bloodGroup: e.target.value })}
                className="h-10 rounded-xl border border-[#E2D9F3] px-3"
              >
                <option>O+</option>
                <option>O-</option>
                <option>A+</option>
                <option>B+</option>
                <option>AB+</option>
              </select>
            </div>
            <input
              type="date"
              value={famForm.dateOfBirth}
              onChange={(e) => setFamForm({ ...famForm, dateOfBirth: e.target.value })}
              className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
            />
            <textarea
              rows={2}
              placeholder="Optional allergies or medical notes"
              value={famForm.medicalNotes}
              onChange={(e) => setFamForm({ ...famForm, medicalNotes: e.target.value })}
              className="w-full rounded-xl border border-[#E2D9F3] p-3"
            />
            <Button type="submit" className="w-full">
              Save Family Profile
            </Button>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
