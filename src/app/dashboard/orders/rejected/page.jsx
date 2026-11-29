import { ManageOrders } from "../../../../views/Dashboard/DashboardUIElements/ManageOrders";

export const metadata = {
  title: "Rejected Orders - Coffee Mern",
};

export default function RejectedOrdersPage() {
  return <ManageOrders status="rejected" />;
}
