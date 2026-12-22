import { Wallet } from "lucide-react";
import { Badge, Card, CardBody } from "@/components/ui/primitives";

export default function FinancePage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">Financeiro</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Controle por sessão ou pacote mensal, cobrança Pix via WhatsApp e exportação Receita Saúde.
          </p>
        </div>
        <Badge tone="sage">Fase 4</Badge>
      </div>

      <Card>
        <CardBody className="py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <Wallet className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Estrutura pronta para a Fase 4
          </h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            As coleções de pacotes, lançamentos financeiros e marcação do Receita Saúde já estão
            modeladas no Cloud Firestore com índices preparados.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
