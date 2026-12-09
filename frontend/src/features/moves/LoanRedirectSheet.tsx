import { Sheet, useSheetControls } from '@/native';
import { nav } from '@/app';
import { Button, EmptyState } from '@/ui';

/** "Prestito" from the "+" menu: loans live in Altro → Prestiti (manage feature). */
export function LoanRedirectSheet() {
  const { dismiss } = useSheetControls();
  return (
    <Sheet detent="auto" title="Nuovo prestito" leading={<Button variant="plain" size="medium" onClick={dismiss}>Annulla</Button>}
      footer={<Button fullWidth onClick={() => { dismiss(); nav.push('/more/loans'); }}>Apri Prestiti</Button>}>
      <EmptyState icon="HandCoins" title="I prestiti sono in Altro" message="Crea il prestito dalla sezione Prestiti per tenere traccia dei rimborsi." />
    </Sheet>
  );
}
