export type Frequency =
  "Semanal" | "Quinzenal" | "Mensal";
export type Status = "Ativa" | "Pausada" | "Cancelada";
export type CancellationReasonCode = "price" | "freight" | "excess" | "no-need" | "products" | "delivery" | "other" | "not-informed";
export type RetentionEvent =
  | { id: string; type: "cancellation"; occurredAt: string; reasonCode: CancellationReasonCode; comment?: string }
  | { id: string; type: "reactivation"; occurredAt: string };
export interface RetentionTracking {
  startedAt: string;
  initialStatus: Status;
  events: RetentionEvent[];
}
export interface CancellationInput {
  reasonCode: CancellationReasonCode;
  comment?: string;
}
export interface Product {
  id: string;
  name: string;
  category: string;
  image: string;
  price: number;
  previousPrice?: number;
  eligible: boolean;
  stock: number;
  quantity: number;
  frequency: Frequency;
}
export interface SubscriptionItem {
  productId: string;
  quantity: number;
  frequency: Frequency;
  substituteId?: string;
  skipOnce?: boolean;
}
export interface Address {
  id: string;
  label: string;
  street: string;
  city: string;
  zip: string;
}
export interface PaymentMethod {
  id: string;
  brand: string;
  last4: string;
  holder: string;
  expiry: string;
}
export interface SubscriptionCycle {
  id: string;
  date: string;
  status: string;
  amount: number;
}
export type CycleDeliveries = Partial<
  Record<Frequency, { date: string; period: string }>
>;
export interface RecurringPurchaseOptions {
  substitute?: string;
  invoice?: "Sim" | "Não";
  cpf?: string;
}
export interface Subscription extends RecurringPurchaseOptions {
  retention?: RetentionTracking;
  originId?: string;
  cycleDeliveries?: CycleDeliveries;
  id: string;
  name: string;
  status: Status;
  paymentStatus?: "Recusado";
  items: SubscriptionItem[];
  date: string;
  period: string;
  addressId: string;
  paymentId: string;
  pausedUntil?: string;
  events: string[];
  history: SubscriptionCycle[];
}
export interface Draft extends RecurringPurchaseOptions {
  name?: string;
  discoveredProductIds?: string[];
  removedProductIds?: string[];
  cycleDeliveries?: CycleDeliveries;
  frequencyPending?: string[];
  source?: "cart" | "catalog" | "purchase";
  items: SubscriptionItem[];
  date: string;
  period: string;
  addressId: string;
  paymentId: string;
}
export interface DeliveryConsolidation {
  id: string;
  addressId: string;
  date: string;
  period: string;
  members: { subscriptionId: string; frequency: Frequency; originalDate: string; originalPeriod: string; routing?: { date?: string; period?: string; addressId?: string } }[];
}
export interface DeliveryAdjustment {
  subscriptionId: string;
  frequency: Frequency;
  scheduledDate: string;
  items?: SubscriptionItem[];
  date?: string;
  period?: string;
  addressId?: string;
  paymentId?: string;
  skipped?: boolean;
}
export interface PrototypeState {
  deliveryAdjustments?: DeliveryAdjustment[];
  deliveryConsolidations?: DeliveryConsolidation[];
  customer?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    cpf: string;
  } | null;
  purchase?: {
    completedItems?: SubscriptionItem[];
    substitute?: string;
    invoice?: string;
    cpf?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    addressId?: string;
    paymentId?: string;
    date?: string;
    period?: string;
  };
  cart: SubscriptionItem[];
  draft: Draft;
  subscriptions: Subscription[];
  addresses: Address[];
  payments: PaymentMethod[];
  lastCreated: string | null;
}
