export function accountReturnPath(value?: string) {
  const deliveryNotice = /^\/minhas-assinaturas\/[0-9]+\/proxima-entrega(?:\?ciclo=(?:Semanal|Quinzenal|Mensal)&ocorrencia=\d{4}-\d{2}-\d{2})?$/;
  return value && (deliveryNotice.test(value) || /^\/(?:loja|listas|minhas-assinaturas(?:\/(?:financeiro|[0-9]+(?:\/(?:editar|historico))?))?|assinatura\/(?:entrega|pagamento|revisao|sucesso)|checkout(?:\/(?:dados|entrega|pagamento|sucesso))?)$/.test(value))
    ? value : "/loja";
}
