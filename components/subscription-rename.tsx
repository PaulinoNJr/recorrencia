"use client";
import { useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import type { Subscription } from "@/types";
import { resolveSubscriptionName } from "@/lib/subscription-name";
import { useStore } from "./store";
import { SubscriptionNameField } from "./subscription-name-field";
import { Button, Modal } from "./ui";

export function SubscriptionRename({ subscription, contextual = false }: { subscription: Subscription; contextual?: boolean }) {
  const { updateSubscription, notify } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState<string | undefined>(undefined);
  return <>
    <button type="button" className={contextual ? "text-action subscription-name-edit" : undefined} aria-label={contextual ? `Editar nome de ${subscription.name}` : "Editar nome"} onClick={() => { setName(subscription.name); setOpen(true); }}><Pencil size={contextual ? 15 : 18} /> Editar nome{!contextual && <ChevronRight size={15} />}</button>
    {open && <Modal title="Editar nome da compra recorrente" onClose={() => setOpen(false)}>
      <SubscriptionNameField compact name={name} items={subscription.items} onChange={setName} />
      <p className="subscription-name-cycle-note">O novo nome identifica esta recorrência no painel, no Financeiro e nos avisos.</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setOpen(false)}>Voltar sem salvar</Button><Button onClick={() => {
        const resolved = resolveSubscriptionName(name, subscription.items);
        if (resolved !== subscription.name) {
          updateSubscription(subscription.id, { name: resolved }, `Nome alterado de “${subscription.name}” para “${resolved}”.`);
          notify(`“${resolved}”: nome atualizado com sucesso.`);
        }
        setOpen(false);
      }}>Salvar nome</Button></div>
    </Modal>}
  </>;
}
