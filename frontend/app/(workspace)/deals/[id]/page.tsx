import { SalesDetail } from "@/features/sales/workflow";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SalesDetail resource="deals" id={id} />;
}
