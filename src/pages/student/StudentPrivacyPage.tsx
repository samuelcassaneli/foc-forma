import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type { Student } from '../../types/domain';
import { NotificationSettingsCard } from '../../components/NotificationSettingsCard';
import { Card } from '../../components/ui';
import { LgpdPrivacyPanel } from '../../components/LgpdPrivacyPanel';

export function StudentPrivacyPage() {
  const { user } = useAuth();
  const [student, setStudent] = useState<Student | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    dataService
      .listStudents(user)
      .then((list) => setStudent(list[0] ?? null))
      .catch(() => setStudent(null))
      .finally(() => setLoaded(true));
  }, [user]);

  // F1: aluno sem personal (ex.: conta grátis que agenda consultoria) também ativa as notificações;
  // só o painel LGPD de saúde/fotos depende do vínculo com um personal.
  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Privacidade e LGPD
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Controle suas autorizações de tratamento de dados sensíveis de saúde e fotos de evolução.
        </p>
      </div>
      <NotificationSettingsCard />
      {student ? (
        <LgpdPrivacyPanel actor={user} student={student} onUpdated={setStudent} />
      ) : (
        loaded && (
          <Card className="p-4 text-sm text-ink-secondary">
            As autorizações de dados de saúde e fotos de evolução aparecem aqui quando você
            estiver vinculado a um personal.
          </Card>
        )
      )}
    </div>
  );
}
