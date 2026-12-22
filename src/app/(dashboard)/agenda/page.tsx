import { CalendarDays } from "lucide-react";
import { Badge, Card, CardBody } from "@/components/ui/primitives";

export default function AgendaPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">Agenda</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sessões semanais, quinzenais, status clínicos e lembretes rápidos via WhatsApp.
          </p>
        </div>
        <Badge tone="sage">Fase 2</Badge>
      </div>

      <Card>
        <CardBody className="py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Estrutura pronta para a Fase 2
          </h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            As tabelas de recorrência e sessões já estão modeladas no banco PostgreSQL com
            suporte a falta cobrada vs. não cobrada e link de teleconsulta.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
