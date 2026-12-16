export interface PaymentGateway {
  name: string;
  initiate(order: {
    id: string;
    amountBdt: number;
  }): Promise<{ kind: "manual" } | { kind: "redirect"; url: string }>;
}

/** Offline payment: the trainer confirms receipt by hand ("mark paid"). */
export const ManualGateway: PaymentGateway = {
  name: "manual",
  async initiate() {
    return { kind: "manual" };
  },
};

// SSLCommerz registers itself here in a later plan.
const gateways = new Map<string, PaymentGateway>([[ManualGateway.name, ManualGateway]]);

export function getGateway(name: string): PaymentGateway {
  const gateway = gateways.get(name);
  if (!gateway) throw new Error(`Unknown payment gateway: "${name}"`);
  return gateway;
}
