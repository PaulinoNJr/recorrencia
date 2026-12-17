export const RECURRING_FREIGHT_CENTS = 990;
export const FREE_FREIGHT_MINIMUM_CENTS = 29900;
export const recurringFreightCents = (productsCents: number) => productsCents <= 0 || productsCents >= FREE_FREIGHT_MINIMUM_CENTS ? 0 : RECURRING_FREIGHT_CENTS;
