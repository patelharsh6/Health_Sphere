import { useEffect, useState } from 'react';
import { doctorAPI } from '../services/api';

export const clinicToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

export default function useAppointmentSlots(doctorId, date) {
  const [version, setVersion] = useState(0);
  const retry = () => setVersion(n => n + 1);
  const [result, setResult] = useState(null);
  useEffect(() => {
    setResult(null);
    if (!doctorId || !date) return;
    let current = true;
    doctorAPI.getSlots(doctorId, date).then(({ data }) => {
      if (current) setResult({ doctorId, date, version, slots: data.data });
    }).catch(() => {
      if (current) setResult({ doctorId, date, version, slots: [], error: 'Could not load slots. Please select a date again.' });
    });
    return () => { current = false; };
  }, [doctorId, date, version]);

  return result && result.date === date && result.doctorId === doctorId
    && result.version === version
    ? { ...result, retry } : { retry, slots: [], loading: Boolean(doctorId && date) };
}
