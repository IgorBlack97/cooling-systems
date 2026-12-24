import { orders } from "../../../modules/orders/app";
import { OrdersListView } from "../../_components/orders-list-view";
import { requireSession } from "../../_lib/session";

type Props = { searchParams: Promise<{ tracking?: string }> };

export default async function OrdersPage({ searchParams }: Props) {
  await requireSession();
  const { tracking = "" } = await searchParams;
  return <OrdersListView orders={orders().listOrders({ trackingNumber: tracking })} query={tracking} />;
}
