import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Video, FlaskConical, Pill, Mic, MicOff, Camera, CameraOff, PhoneOff, CheckCircle2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, useToast } from '../../components/ui/Primitives';
import { apiFetch, formatInr } from '../../lib/api';

interface LabTestRow {
  id: string;
  diagnostic_centre_name: string;
  city: string;
  area: string;
  test_name: string;
  category: string;
  price: number;
  home_collection_available: number;
  turnaround_hours: number;
  preparation_notes: string;
}

interface LabBookingRow {
  id: string;
  booking_code: string;
  test_name: string;
  diagnostic_centre_name: string;
  booking_date: string;
  booking_time: string;
  collection_type: string;
  status: string;
}

interface PharmacyRow {
  id: string;
  name: string;
  license_number: string;
  city: string;
  area: string;
}

interface MedicineOrderRow {
  id: string;
  order_code: string;
  pharmacy_name: string;
  prescription_code: string;
  total_amount: number;
  verification_status: string;
  order_status: string;
}

export function PatientServicesPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const initialTab = (searchParams.get('tab') as 'video' | 'labs' | 'pharmacy') || 'labs';
  const [tab, setTab] = useState<'video' | 'labs' | 'pharmacy'>(initialTab);

  // Video demo controls
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [inDemoRoom, setInDemoRoom] = useState(false);

  // Labs
  const [tests, setTests] = useState<LabTestRow[]>([]);
  const [labBookings, setLabBookings] = useState<LabBookingRow[]>([]);
  const [labCity, setLabCity] = useState('');

  // Pharmacy
  const [pharmacies, setPharmacies] = useState<PharmacyRow[]>([]);
  const [orders, setOrders] = useState<MedicineOrderRow[]>([]);
  const [prescriptions, setPrescriptions] = useState<Array<{ id: string; prescription_code: string; diagnosis: string }>>([]);
  const [selectedRxId, setSelectedRxId] = useState('');
  const [selectedPharmId, setSelectedPharmId] = useState('');

  const loadServices = async () => {
    const [labRes, pharmRes, rxRes] = await Promise.all([
      apiFetch<{ tests: LabTestRow[]; bookings: LabBookingRow[] }>(
        `/api/ops/services/labs${labCity ? `?city=${encodeURIComponent(labCity)}` : ''}`
      ),
      apiFetch<{ pharmacies: PharmacyRow[]; orders: MedicineOrderRow[] }>('/api/ops/services/pharmacy'),
      apiFetch<{ prescriptions: Array<{ id: string; prescription_code: string; diagnosis: string }> }>(
        '/api/clinical/prescriptions'
      ),
    ]);
    setTests(labRes.tests);
    setLabBookings(labRes.bookings);
    setPharmacies(pharmRes.pharmacies);
    setOrders(pharmRes.orders);
    setPrescriptions(rxRes.prescriptions);
    if (pharmRes.pharmacies[0] && !selectedPharmId) setSelectedPharmId(pharmRes.pharmacies[0].id);
    if (rxRes.prescriptions[0] && !selectedRxId) setSelectedRxId(rxRes.prescriptions[0].id);
  };

  useEffect(() => {
    loadServices();
  }, [labCity]);

  const bookLab = async (testId: string) => {
    const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(Date.now() + 86400000)
    );
    const res = await apiFetch<{ bookingCode: string }>('/api/ops/services/labs/book', {
      method: 'POST',
      body: JSON.stringify({
        labTestId: testId,
        collectionType: 'home_collection',
        bookingDate: tomorrow,
        bookingTime: '08:00',
        address: 'Registered Home Address',
      }),
    });
    toast(`Lab booking ${res.bookingCode} scheduled!`, 'success');
    await loadServices();
  };

  const orderMedicines = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ orderCode: string }>('/api/ops/services/pharmacy/order', {
        method: 'POST',
        body: JSON.stringify({
          pharmacyId: selectedPharmId,
          prescriptionId: selectedRxId,
          items: [{ name: 'Prescribed Medicines Pack' }],
          deliveryAddress: 'Registered Home Address',
        }),
      });
      toast(`Order ${res.orderCode} submitted for pharmacist verification!`, 'success');
      await loadServices();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Order failed', 'error');
    }
  };

  return (
    <AppShell title="Healthcare Services" showBack>
      <div className="space-y-5">
        <div className="flex gap-2 overflow-x-auto cs-no-scrollbar">
          {[
            { id: 'labs', label: 'Lab Tests', icon: <FlaskConical className="h-4 w-4" /> },
            { id: 'pharmacy', label: 'Pharmacy Orders', icon: <Pill className="h-4 w-4" /> },
            { id: 'video', label: 'Video Consultation', icon: <Video className="h-4 w-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold cursor-pointer ${
                tab === item.id
                  ? 'bg-[#2E2A4A] text-white'
                  : 'bg-white border border-[#E2D9F3] text-[#6B6085]'
              }`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>

        {/* LAB TESTS */}
        {tab === 'labs' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#1F1738]">Diagnostic Centres & Lab Tests (Demo)</h2>
              <select
                value={labCity}
                onChange={(e) => setLabCity(e.target.value)}
                className="h-9 rounded-xl border border-[#E2D9F3] bg-white px-3 text-xs font-semibold"
              >
                <option value="">All Cities</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Visakhapatnam">Visakhapatnam</option>
                <option value="Vijayawada">Vijayawada</option>
                <option value="Guntur">Guntur</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tests.map((test) => (
                <div key={test.id} className="cs-card p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center">
                      <Badge tone="peach">{test.category}</Badge>
                      <span className="text-sm font-extrabold text-[#1F1738]">{formatInr(test.price)}</span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-extrabold text-[#1F1738]">{test.test_name}</h3>
                    <p className="text-xs text-[#6B6085] mt-1">
                      {test.diagnostic_centre_name} · {test.city}
                    </p>
                    <p className="text-[11px] text-[#6B6085] mt-2">
                      Reports in {test.turnaround_hours}h · {test.preparation_notes}
                    </p>
                  </div>
                  <Button size="sm" className="mt-4 w-full" onClick={() => bookLab(test.id)}>
                    Book Home Sample Collection
                  </Button>
                </div>
              ))}
            </div>

            {labBookings.length > 0 && (
              <div className="cs-card p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#1F1738]">Your Lab Bookings</h3>
                <div className="space-y-2">
                  {labBookings.map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-2xl bg-[#F7F3FC] p-3 text-xs">
                      <div>
                        <span className="font-bold text-[#1F1738]">{b.test_name}</span>
                        <div className="text-[#6B6085]">
                          {b.booking_code} · {b.booking_date} {b.booking_time} ({b.collection_type.replace('_', ' ')})
                        </div>
                      </div>
                      <Badge tone="green">{b.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PHARMACY */}
        {tab === 'pharmacy' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 cs-card p-5 space-y-4">
              <Badge tone="green">Prescription-Verified Demo Pharmacy</Badge>
              <h2 className="text-base font-extrabold text-[#1F1738]">Order Prescribed Medicines</h2>
              <p className="text-xs text-[#6B6085]">
                Prescription-only medicines require a verified doctor prescription before a licensed partner pharmacy can process your request.
              </p>

              <form onSubmit={orderMedicines} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Select Digital Prescription</label>
                  <select
                    required
                    value={selectedRxId}
                    onChange={(e) => setSelectedRxId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  >
                    {prescriptions.map((rx) => (
                      <option key={rx.id} value={rx.id}>
                        {rx.prescription_code} — {rx.diagnosis}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Select Licensed Pharmacy (Demo)</label>
                  <select
                    required
                    value={selectedPharmId}
                    onChange={(e) => setSelectedPharmId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#E2D9F3] px-3"
                  >
                    {pharmacies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.city})
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" className="w-full" disabled={!selectedRxId}>
                  Submit Prescription Order Request
                </Button>
              </form>
            </div>

            <div className="lg:col-span-7 cs-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#1F1738]">Medicine Order Requests</h3>
              {orders.length === 0 ? (
                <p className="text-xs text-[#6B6085]">No medicine orders requested yet.</p>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="rounded-2xl bg-[#F7F3FC] p-3.5 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-bold text-[#1F1738]">
                        {o.order_code} · {o.pharmacy_name}
                      </div>
                      <div className="text-[#6B6085]">
                        Rx: {o.prescription_code} · Verification: {o.verification_status.replace('_', ' ')}
                      </div>
                    </div>
                    <Badge tone="blue">{o.order_status}</Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* VIDEO CONSULTATION DEMO ROOM */}
        {tab === 'video' && (
          <div className="cs-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge tone="amber">Demo Video Consultation Experience (No Live External Provider Configured)</Badge>
                <h2 className="mt-2 text-lg font-extrabold text-[#1F1738]">
                  RamReddy Caresync Virtual Consultation Room
                </h2>
                <p className="text-xs text-[#6B6085]">
                  When a real WebRTC/Agora/Daily API key is configured, this room connects directly to your doctor.
                </p>
              </div>
              <Button variant={inDemoRoom ? 'danger' : 'primary'} onClick={() => setInDemoRoom((v) => !v)}>
                {inDemoRoom ? (
                  <>
                    <PhoneOff className="h-4 w-4" /> Leave Demo Preview
                  </>
                ) : (
                  <>
                    <Video className="h-4 w-4" /> Enter Demo Consultation Preview
                  </>
                )}
              </Button>
            </div>

            <div className="rounded-3xl bg-[#2E2A4A] text-white p-8 text-center space-y-4">
              {inDemoRoom ? (
                <>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-[#F6CF92]">
                    <CheckCircle2 className="h-4 w-4" /> Demo Consultation Preview Active (Simulated Stream)
                  </div>
                  <p className="text-sm text-white/80 max-w-md mx-auto">
                    Audio and camera hardware controls below are in local preview mode. Digital prescriptions issued by your doctor sync automatically to your Health Locker.
                  </p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMicOn((m) => !m)}
                      className="h-12 w-12 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                    >
                      {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5 text-[#FECACA]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCamOn((c) => !c)}
                      className="h-12 w-12 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                    >
                      {camOn ? <Camera className="h-5 w-5" /> : <CameraOff className="h-5 w-5 text-[#FECACA]" />}
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-white/75">
                  Click "Enter Demo Consultation Preview" above to test consultation room controls.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
