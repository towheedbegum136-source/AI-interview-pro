import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

export async function recordAdminAction(
  action: string,
  targetType: string,
  details: string,
  targetId?: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const payload: Record<string, unknown> = {
      adminUid: user.uid,
      adminEmail: (user.email || '').slice(0, 254),
      action: action.slice(0, 120),
      targetType: targetType.slice(0, 80),
      details: details.slice(0, 1000),
      createdAt: serverTimestamp(),
    };
    if (targetId) {
      payload.targetId = targetId.slice(0, 128);
    }
    await addDoc(collection(db, 'adminLogs'), payload);
  } catch (err) {
    console.warn('Could not write admin audit log:', err);
  }
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
