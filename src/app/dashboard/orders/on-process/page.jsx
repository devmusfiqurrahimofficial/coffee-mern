import { ManageOrders } from "../../../../views/Dashboard/DashboardUIElements/ManageOrders";

export const metadata = {
  title: "Orders On Process - Coffee Mern",
};

export default function OnProcessOrdersPage() {
  return <ManageOrders status="out_for_delivery" />;
}
