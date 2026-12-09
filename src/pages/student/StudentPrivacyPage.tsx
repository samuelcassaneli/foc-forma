import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type { Student } from '../../types/domain';
import { NotificationSettingsCard } from '../../components/NotificationSettingsCard';
import { LgpdPrivacyPanel } from '../../components/LgpdPrivacyPanel';

export function StudentPrivacyPage() {
  const { user } = useAuth();
  const [student, setStudent] = useState<Student | null>(null);

  useEffect(() => {
    if (!user) return;
    dataService.listStudents(user).then((list) => setStudent(list[0] ?? null));
  }, [user]);

  if (!user || !student) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
          Privacidade e LGPD
        </h1>
        <p className="mt-1 text-sm text-[#4a5058]">
          Controle suas autorizações de tratamento de dados sensíveis de saúde e fotos de evolução.
        </p>
      </div>
      <NotificationSettingsCard />
      <LgpdPrivacyPanel actor={user} student={student} onUpdated={setStudent} />
    </div>
  );
}
