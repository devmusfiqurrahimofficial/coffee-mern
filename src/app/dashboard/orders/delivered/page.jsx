import { ManageOrders } from "../../../../views/Dashboard/DashboardUIElements/ManageOrders";

export const metadata = {
  title: "Delivered Orders - Coffee Mern",
};

export default function DeliveredOrdersPage() {
  return <ManageOrders status="delivered" />;
}
