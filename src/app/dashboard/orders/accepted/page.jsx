import { ManageOrders } from "../../../../views/Dashboard/DashboardUIElements/ManageOrders";

export const metadata = {
  title: "Accepted Orders - Coffee Mern",
};

export default function AcceptedOrdersPage() {
  return <ManageOrders status="accepted" />;
}
