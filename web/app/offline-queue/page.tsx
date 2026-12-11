import { PageHeading } from "@/components/PageHeading";
import { OfflineQueueList } from "@/components/OfflineQueueList";

export default function OfflineQueuePage() {
  return <div className="stack">
    <PageHeading title="Thao tác chờ gửi" back={{ href: "/", label: "Tổng quan" }} />
    <OfflineQueueList />
  </div>;
}
