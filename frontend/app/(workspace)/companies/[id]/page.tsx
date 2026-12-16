import { RecordDetail } from "@/features/records/record-detail";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RecordDetail resource="companies" id={id} />;
}
